import unittest
from unittest.mock import patch

from flask import Flask, jsonify
from flask_login import LoginManager

from models import Gift, User, db
from routes.auth import auth_bp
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
        self.app.register_blueprint(public_bp)

        with self.app.app_context():
            db.create_all()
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

        with patch("routes.public.random.shuffle") as shuffle:
            self.client.get(f"/api/public/{self.share_token}/items")

        shuffle.assert_not_called()


if __name__ == "__main__":
    unittest.main()
