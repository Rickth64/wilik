import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from flask import Flask, jsonify
from flask_login import LoginManager
from flask_migrate import Migrate, downgrade, upgrade
from sqlalchemy import Boolean, Float, Integer, String, inspect, text

from models import AppSettings, Gift, User, db
from routes.auth import auth_bp
from routes.items import items_bp
from routes.public import public_bp


class WishlistOrderTestCase(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.config.update(
            SECRET_KEY="test-secret",
            SQLALCHEMY_DATABASE_URI="sqlite:///:memory:",
            TESTING=True,
        )
        db.init_app(self.app)
        login_manager = LoginManager(self.app)

        @login_manager.user_loader
        def load_user(user_id):
            return db.session.get(User, int(user_id))

        @login_manager.unauthorized_handler
        def unauthorized():
            return jsonify({"error": "Login required"}), 401

        self.app.register_blueprint(auth_bp)
        self.app.register_blueprint(items_bp)
        self.app.register_blueprint(public_bp)

        with self.app.app_context():
            db.create_all()
            db.session.add(AppSettings(id=1, app_name="Wilik"))
            owner = User(username="owner", random_order_enabled=False)
            owner.gifts = [
                Gift(title="First", rating=5, sort_order=0),
                Gift(title="Second", rating=4, sort_order=0),
                Gift(title="Third", rating=3, sort_order=0),
            ]
            db.session.add(owner)
            db.session.commit()
            self.owner_id = owner.id
            self.share_token = owner.share_token

        self.client = self.app.test_client()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.drop_all()

    def login_as_owner(self):
        with self.client.session_transaction() as session:
            session["_user_id"] = str(self.owner_id)
            session["_fresh"] = True

    def test_owner_can_save_random_order_setting_and_public_list_shuffles(self):
        self.login_as_owner()
        response = self.client.put("/api/account", json={"random_order_enabled": True})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["random_order_enabled"])

        with patch("routes.public.random.shuffle", side_effect=lambda gifts: gifts.reverse()):
            response = self.client.get(f"/api/public/{self.share_token}/items")

        self.assertEqual([item["title"] for item in response.get_json()], ["Third", "Second", "First"])

    def test_fixed_order_remains_the_default(self):
        response = self.client.get(f"/api/public/{self.share_token}")
        self.assertFalse(response.get_json()["random_order_enabled"])
        self.assertFalse(response.get_json()["guest_sort_by_rating_enabled"])

        with patch("routes.public.random.shuffle") as shuffle:
            self.client.get(f"/api/public/{self.share_token}/items")

        shuffle.assert_not_called()

    def test_owner_can_enable_guest_rating_sorting(self):
        self.login_as_owner()
        response = self.client.put(
            "/api/account",
            json={"guest_sort_by_rating_enabled": True},
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json()["guest_sort_by_rating_enabled"])

        public_response = self.client.get(f"/api/public/{self.share_token}")
        self.assertTrue(public_response.get_json()["guest_sort_by_rating_enabled"])

    def test_rating_changes_preserve_global_order_and_new_items_append(self):
        self.login_as_owner()
        items = self.client.get("/api/items").get_json()
        first_item = next(item for item in items if item["title"] == "First")

        response = self.client.patch(
            f"/api/items/{first_item['id']}/rating",
            json={"rating": 1},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["sort_order"], 0)

        response = self.client.post("/api/items", json={"title": "Fourth"})
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["sort_order"], 1)


class GlobalOrderMigrationTestCase(unittest.TestCase):
    def test_upgrade_preserves_existing_display_order_as_global_order(self):
        migrations_directory = str(Path(__file__).parent / "migrations")

        with TemporaryDirectory() as temporary_directory:
            database_path = Path(temporary_directory) / "migration-test.db"
            app = Flask(__name__)
            app.config.update(
                SQLALCHEMY_DATABASE_URI=f"sqlite:///{database_path.as_posix()}",
                TESTING=True,
            )
            db.init_app(app)
            Migrate(app, db, directory=migrations_directory)

            with app.app_context():
                upgrade(directory=migrations_directory, revision="j9c0d1e2f3g5")

                def insert_row(connection, table, overrides):
                    columns = inspect(db.engine).get_columns(table)
                    values = dict(overrides)
                    for column in columns:
                        name = column["name"]
                        if (
                            name in values
                            or column["primary_key"]
                            or column["nullable"]
                            or column["default"] is not None
                        ):
                            continue
                        column_type = column["type"]
                        if isinstance(column_type, Boolean):
                            values[name] = 0
                        elif isinstance(column_type, Integer):
                            values[name] = 1
                        elif isinstance(column_type, Float):
                            values[name] = 0.0
                        elif isinstance(column_type, String):
                            values[name] = f"test-{name}"[: column_type.length]
                        else:
                            self.fail(f"Unhandled required column {table}.{name}")
                    names = ", ".join(values)
                    placeholders = ", ".join(f":{name}" for name in values)
                    connection.execute(
                        text(f"INSERT INTO {table} ({names}) VALUES ({placeholders})"),
                        values,
                    )

                with db.engine.begin() as connection:
                    insert_row(
                        connection,
                        "user",
                        {"username": "owner", "share_token": "migration-test-token"},
                    )
                    owner_id = connection.execute(
                        text('SELECT id FROM "user" WHERE username = :username'),
                        {"username": "owner"},
                    ).scalar_one()
                    gifts = [
                        ("B fifth", 5, 1),
                        ("A fifth", 5, 0),
                        ("C fifth", 5, None),
                        ("B third", 3, 1),
                        ("A third", 3, 0),
                        ("Z unrated", None, None),
                        ("A unrated", None, None),
                    ]
                    for title, rating, sort_order in gifts:
                        insert_row(
                            connection,
                            "gift",
                            {
                                "owner_id": owner_id,
                                "title": title,
                                "rating": rating,
                                "sort_order": sort_order,
                            },
                        )

                upgrade(directory=migrations_directory, revision="head")
                with db.engine.connect() as connection:
                    ordered_titles = connection.execute(
                        text(
                            "SELECT title FROM gift WHERE owner_id = :owner_id "
                            "ORDER BY sort_order"
                        ),
                        {"owner_id": owner_id},
                    ).scalars().all()
                    rating_sort_default = connection.execute(
                        text(
                            'SELECT guest_sort_by_rating_enabled FROM "user" '
                            "WHERE id = :owner_id"
                        ),
                        {"owner_id": owner_id},
                    ).scalar_one()

                self.assertEqual(
                    ordered_titles,
                    ["A fifth", "B fifth", "C fifth", "A third", "B third", "A unrated", "Z unrated"],
                )
                self.assertEqual(rating_sort_default, 0)

                downgrade(directory=migrations_directory, revision="j9c0d1e2f3g5")
                columns = {column["name"] for column in inspect(db.engine).get_columns("user")}
                self.assertNotIn("guest_sort_by_rating_enabled", columns)
                db.session.remove()
                db.engine.dispose()


if __name__ == "__main__":
    unittest.main()
