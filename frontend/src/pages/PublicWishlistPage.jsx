import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import Logo from '../components/Logo'
import Modal from '../components/Modal'
import PublicGiftCard from '../components/PublicGiftCard'
import { GiftIcon, SparkleIcon, SpinnerIcon } from '../components/Icons'
import { sortGifts, sortGiftsByPrice, sortGiftsByRating } from '../sortGifts'
import { themeStyle } from '../themePresets'
import { useI18n } from '../i18n'
import LanguageMenu from '../components/LanguageMenu'

const API_BASE = '/api'

function uniqueValues(items, field) {
  return [...new Set(items.map((item) => item[field]).filter((value) => value))].sort((a, b) =>
    a.localeCompare(b)
  )
}

// compact input-group-style control: a "Label"/"Brand" prefix + a button that opens a
// checkbox popover, so picking several values doesn't grow into a long row of chips
function MultiSelectFilter({ label, options, selected, onToggle }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const summary = selected.length === 0 ? t('All') : selected.length === 1 ? selected[0] : t('{count} selected', { count: selected.length })

  return (
    <div className="wishlist-toolbar__dropdown" ref={containerRef}>
      <div className="wishlist-toolbar__control">
        <span className="wishlist-toolbar__control-label">{label}</span>
        <button
          type="button"
          className="wishlist-toolbar__control-value"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          {summary}
          <span className="wishlist-toolbar__control-caret" />
        </button>
      </div>
      {open && (
        <div className="wishlist-toolbar__popover">
          {options.map((option) => (
            <label key={option} className="wishlist-toolbar__popover-option">
              <input type="checkbox" checked={selected.includes(option)} onChange={() => onToggle(option)} />
              {option}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

// same input-group chrome and popover as MultiSelectFilter above, but for a single choice:
// radio inputs instead of checkboxes (same left-of-text indicator, shape signals single- vs
// multi-select), and picking an option applies it immediately and closes the popover
function SingleSelectDropdown({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const current = options.find((option) => option.value === value)

  return (
    <div className="wishlist-toolbar__dropdown" ref={containerRef}>
      <div className="wishlist-toolbar__control">
        <span className="wishlist-toolbar__control-label">{label}</span>
        <button
          type="button"
          className="wishlist-toolbar__control-value wishlist-toolbar__control-value--sort"
          aria-haspopup="true"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          {current?.label}
          <span className="wishlist-toolbar__control-caret" />
        </button>
      </div>
      {open && (
        <div className="wishlist-toolbar__popover">
          {options.map((option) => (
            <label key={option.value} className="wishlist-toolbar__popover-option">
              <input
                type="radio"
                name={`sort-${label}`}
                checked={option.value === value}
                onChange={() => {
                  onChange(option.value)
                  setOpen(false)
                }}
              />
              {option.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

function PublicWishlistPage({ appName, showAllWishlistsButton = false }) {
  const { t, publicLanguageButtonEnabled, languageMenuVisible } = useI18n()
  // the admin can show it to every visitor; anyone who turned on their own navbar button gets it too
  const showLanguageButton = publicLanguageButtonEnabled || languageMenuVisible
  const { token } = useParams()
  const [owner, setOwner] = useState(undefined) // undefined = loading, null = invalid link
  const [items, setItems] = useState([])
  const [itemsLoading, setItemsLoading] = useState(true)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [sortBy, setSortBy] = useState('wishlist')
  const [labelFilters, setLabelFilters] = useState([])
  const [brandFilters, setBrandFilters] = useState([])
  const [claimDialog, setClaimDialog] = useState(null)
  const [claimEmailState, setClaimEmailState] = useState({ token, value: '' })
  const claimEmail = claimEmailState.token === token ? claimEmailState.value : ''
  const [claimAmount, setClaimAmount] = useState('')
  const [claimDialogError, setClaimDialogError] = useState(null)
  const [claimDialogPending, setClaimDialogPending] = useState(false)
  const claimEmailInputRef = useRef(null)

  function toggleFilter(setFilters, value) {
    setFilters((current) => (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]))
  }

  useEffect(() => {
    fetch(`${API_BASE}/public/${token}`)
      .then((response) => (response.ok ? response.json() : null))
      .then(setOwner)
    fetch(`${API_BASE}/public/${token}/items`)
      .then((response) => (response.ok ? response.json() : []))
      .then(setItems)
      .finally(() => setItemsLoading(false))
  }, [token])

  useEffect(() => {
    fetch(`${API_BASE}/me`, { credentials: 'include' }).then((response) => setIsLoggedIn(response.ok))
  }, [])

  useEffect(() => {
    document.title = owner ? owner.list_name : appName
  }, [owner, appName])

  function updateItem(updated) {
    setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)))
  }

  function postAction(itemId, action, body) {
    return fetch(`${API_BASE}/public/${token}/items/${itemId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    }).then((response) =>
      response.json().then((data) => {
        if (!response.ok) {
          const error = new Error(t(data.error || 'Something went wrong'))
          error.code = data.error
          throw error
        }
        return data
      })
    )
  }

  function claimTokenKey(giftId) {
    return `wilik-claim-${giftId}`
  }

  function claimQuantityKey(giftId) {
    return `wilik-claim-quantity-${giftId}`
  }

  function setClaimEmail(value) {
    setClaimEmailState({ token, value })
  }

  function openClaimDialog(gift, action, options = {}) {
    setClaimAmount(String(options.claimedQuantity ?? 1))
    setClaimDialogError(null)
    setClaimDialogPending(false)
    setClaimDialog({ gift, action, ...options })
  }

  function closeClaimDialog() {
    if (claimDialogPending) return
    setClaimDialog(null)
    setClaimDialogError(null)
  }

  function handleClaim(gift) {
    const claimToken = localStorage.getItem(claimTokenKey(gift.id))
    if (!claimToken) {
      openClaimDialog(gift, 'claim')
      return
    }

    postAction(gift.id, 'verify-claim', { claim_token: claimToken })
      .then((claim) => {
        localStorage.setItem(claimQuantityKey(gift.id), String(claim.claim_quantity))
        openClaimDialog(gift, 'claim', {
          claimToken,
          claimedQuantity: claim.claim_quantity,
        })
      })
      .catch((error) => {
        if (error.code === 'Claim token not found') {
          localStorage.removeItem(claimTokenKey(gift.id))
          localStorage.removeItem(claimQuantityKey(gift.id))
          openClaimDialog(gift, 'claim')
          return
        }
        alert(error.message)
      })
  }

  function handleClaimDialogSubmit(event) {
    event.preventDefault()
    if (!claimDialog || claimDialogPending || claimAmountUnchanged) return

    setClaimDialogPending(true)
    setClaimDialogError(null)
    const requestAction =
      claimDialog.action === 'claim' ? 'claim' : claimDialog.action === 'unclaim' ? 'unclaim' : 'verify-claim'
    const requestBody =
      claimDialog.action === 'claim'
        ? claimDialog.claimToken
          ? {
              claim_token: claimDialog.claimToken,
              quantity: Number(claimAmount) - (claimDialog.claimedQuantity ?? 0),
            }
          : { email: claimEmail.trim(), quantity: Number(claimAmount) }
        : claimDialog.action === 'unclaim'
          ? { claim_token: claimDialog.claimToken, quantity: Number(claimAmount) }
          : { email: claimEmail.trim() }
    postAction(claimDialog.gift.id, requestAction, requestBody)
      .then((result) => {
        if (result.claim_token) {
          localStorage.setItem(claimTokenKey(claimDialog.gift.id), result.claim_token)
          localStorage.setItem(claimQuantityKey(claimDialog.gift.id), String(result.claim_quantity || 1))
        }
        if (claimDialog.action === 'unclaim') {
          if (result.claim_quantity > 0) {
            localStorage.setItem(claimQuantityKey(claimDialog.gift.id), String(result.claim_quantity))
          } else {
            localStorage.removeItem(claimTokenKey(claimDialog.gift.id))
            localStorage.removeItem(claimQuantityKey(claimDialog.gift.id))
          }
        }
        if (claimDialog.action === 'claim' || claimDialog.action === 'unclaim') updateItem(result)
        else updateItem({ ...claimDialog.gift })
        setClaimDialog(null)
      })
      .catch((error) => {
        if (
          (claimDialog.action === 'unclaim' || (claimDialog.action === 'claim' && claimDialog.claimToken)) &&
          error.code === 'Claim token not found'
        ) {
          localStorage.removeItem(claimTokenKey(claimDialog.gift.id))
          localStorage.removeItem(claimQuantityKey(claimDialog.gift.id))
          setClaimDialog({
            gift: claimDialog.gift,
            action: claimDialog.action === 'unclaim' ? 'verify' : 'claim',
          })
          setClaimDialogError(null)
          return
        }
        setClaimDialogError(error.message)
      })
      .finally(() => setClaimDialogPending(false))
  }

  function handleUnclaim(gift) {
    const claimToken = localStorage.getItem(claimTokenKey(gift.id))
    if (claimToken) {
      postAction(gift.id, 'verify-claim', { claim_token: claimToken })
        .then((claim) => {
          localStorage.setItem(claimQuantityKey(gift.id), String(claim.claim_quantity))
          openClaimDialog(gift, 'unclaim', {
            claimToken,
            maxQuantity: claim.claim_quantity,
          })
        })
        .catch((error) => {
          if (error.code === 'Claim token not found') {
            localStorage.removeItem(claimTokenKey(gift.id))
            localStorage.removeItem(claimQuantityKey(gift.id))
            openClaimDialog(gift, 'verify')
            return
          }
          alert(error.message)
        })
      return
    }

    // Confirming the email only recognizes this browser as the claimant;
    // an actual release still needs a second, explicit click.
    openClaimDialog(gift, 'verify')
  }

  // used at quantity > 1 (or unlimited) via the "manage your claim" link: recognizes an
  // existing claim by email without creating or deleting anything, so a visitor who
  // already claimed a copy on another device can find their way back to "Release this
  // gift" instead of accidentally claiming an extra, separate copy
  function handleManageClaim(gift) {
    openClaimDialog(gift, 'verify')
  }

  if (owner === undefined) return null

  if (owner === null) {
    return (
      <div className="app">
        <nav className="topbar">
          <div className="topbar__left">
            <Link to="/" className="topbar__brand">
              <Logo size={64} />
              <span>{appName}</span>
            </Link>
          </div>
          <div className="topbar__actions topbar__actions--static">
            {showAllWishlistsButton && (
              <Link to={isLoggedIn ? '/wishlist/browse' : '/directory'}>
                <GiftIcon /> {t('All wishlists')}
              </Link>
            )}
            {showLanguageButton && <LanguageMenu />}
          </div>
        </nav>
        <main>
          <div className="empty-state">
            <GiftIcon width={56} height={56} strokeWidth={1.4} />
            <h3>{t('Link not found')}</h3>
            <p>{t("This wishlist link doesn't exist (anymore)")}</p>
          </div>
        </main>
      </div>
    )
  }

  const labelOptions = owner.guest_filter_by_label_enabled ? uniqueValues(items, 'label') : []
  const brandOptions = owner.guest_filter_by_brand_enabled ? uniqueValues(items, 'brand') : []
  const showLabelFilter = labelOptions.length >= 2
  const showBrandFilter = brandOptions.length >= 2
  // The chosen default order is always available; the dropdown only appears when guests
  // have an explicit alternative to select.
  const showSortControl = owner.guest_sort_by_price_enabled || owner.guest_sort_by_rating_enabled
  const showToolbarControls = showSortControl || showLabelFilter || showBrandFilter

  const filtered = items
    .filter((item) => labelFilters.length === 0 || labelFilters.includes(item.label))
    .filter((item) => brandFilters.length === 0 || brandFilters.includes(item.brand))
  const fullyClaimedCount = filtered.filter((item) => item.fully_claimed).length

  const sorted =
    sortBy === 'price'
      ? sortGiftsByPrice(filtered)
      : sortBy === 'rating'
        ? sortGiftsByRating(filtered)
        : owner.random_order_enabled
          ? filtered
          : sortGifts(filtered)
  const claimDialogMinQuantity =
    claimDialog?.action === 'claim' && claimDialog.claimToken ? claimDialog.claimedQuantity : 1
  const claimDialogMaxQuantity =
    claimDialog?.action === 'unclaim'
      ? claimDialog.maxQuantity
      : claimDialog?.action === 'claim' && claimDialog.gift.quantity != null
        ? Math.max(
            claimDialogMinQuantity,
            claimDialog.gift.quantity -
              (claimDialog.gift.claimed_count ?? 0) +
              (claimDialog.claimedQuantity ?? 0)
          )
        : undefined
  const showClaimQuantity =
    claimDialog &&
    claimDialog.action !== 'verify' &&
    (claimDialogMaxQuantity == null || claimDialogMaxQuantity > claimDialogMinQuantity)
  const showClaimQuantityButtons =
    showClaimQuantity &&
    claimDialogMaxQuantity != null &&
    claimDialogMaxQuantity - claimDialogMinQuantity + 1 <= 10
  const showClaimQuantityInput = showClaimQuantity && !showClaimQuantityButtons
  const claimQuantityLabel =
    claimDialog?.action === 'claim' && claimDialog.claimToken
      ? 'Total copies to claim'
      : claimDialog?.action === 'claim'
        ? 'Copies to claim'
        : 'Copies to release'
  const claimAmountUnchanged =
    claimDialog?.action === 'claim' &&
    Boolean(claimDialog.claimToken) &&
    Number(claimAmount) === claimDialog.claimedQuantity

  return (
    <div className="app" style={themeStyle(owner.theme_color)}>
      <nav className="topbar">
        <div className="topbar__left">
          <Link to="/" className="topbar__brand">
            <Logo size={64} />
            <span>{appName}</span>
          </Link>
        </div>
        <div className="topbar__actions topbar__actions--static">
          {showAllWishlistsButton && (
            <Link to={isLoggedIn ? '/wishlist/browse' : '/directory'}>
              <GiftIcon /> {t('All wishlists')}
            </Link>
          )}
          {showLanguageButton && <LanguageMenu />}
        </div>
      </nav>
      <p className="page__hint" style={{ maxWidth: 700, margin: '0 auto 16px' }}>
        {t("Claim an item by clicking {button} so others know it's taken. The recipient won't be notified.", {
          button: <span className="page__hint-highlight">{t('Get this gift')}</span>,
        })}
      </p>
      <div className="wishlist-toolbar">
        <h2>
          {owner.list_name}
          {!itemsLoading && (
            <span className="wishlist-toolbar__count">
              {t(filtered.length === 1 ? '1 gift' : '{count} gifts', { count: filtered.length })}
              <>
                {' · '}
                {t('{count} available', { count: filtered.length - fullyClaimedCount })}
                {' · '}
                {t('{count} fully claimed', { count: fullyClaimedCount })}
              </>
            </span>
          )}
        </h2>
      </div>
      {showToolbarControls && (
        <div className="wishlist-toolbar__controls">
          {showSortControl && (
            <SingleSelectDropdown
              label={t('Sort')}
              value={sortBy}
              onChange={setSortBy}
              options={[
                {
                  value: 'wishlist',
                  label: t(owner.random_order_enabled ? 'Random order' : 'Wishlist order'),
                },
                ...(owner.guest_sort_by_rating_enabled
                  ? [{ value: 'rating', label: t('Highest rated') }]
                  : []),
                ...(owner.guest_sort_by_price_enabled
                  ? [{ value: 'price', label: t('Lowest price') }]
                  : []),
              ]}
            />
          )}
          {showLabelFilter && (
            <MultiSelectFilter
              label={t('Label')}
              options={labelOptions}
              selected={labelFilters}
              onToggle={(value) => toggleFilter(setLabelFilters, value)}
            />
          )}
          {showBrandFilter && (
            <MultiSelectFilter
              label={t('Brand')}
              options={brandOptions}
              selected={brandFilters}
              onToggle={(value) => toggleFilter(setBrandFilters, value)}
            />
          )}
        </div>
      )}
      <main>
        <div className="gift-grid">
          {sorted.length === 0 && items.length > 0 && (
            <div className="empty-state">
              <SparkleIcon />
              <h3>{t('No items match your filters')}</h3>
              <p>{t('Try a different label or brand')}</p>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setLabelFilters([])
                  setBrandFilters([])
                }}
              >
                {t('Clear filters')}
              </button>
            </div>
          )}
          {itemsLoading && (
            <div className="empty-state">
              <SpinnerIcon width={32} height={32} />
              <p>{t('Loading…')}</p>
            </div>
          )}
          {!itemsLoading && items.length === 0 && (
            <div className="empty-state">
              <SparkleIcon />
              <h3>{t('This wishlist is empty')}</h3>
              <p>{t('Nothing has been added yet, check back later')}</p>
            </div>
          )}
          {sorted.map((item) => (
            <PublicGiftCard
              key={item.id}
              gift={item}
              currency={owner.currency}
              decimalSeparator={owner.decimal_separator}
              showBackgroundPattern={owner.show_background_pattern}
              onClaim={handleClaim}
              onUnclaim={handleUnclaim}
              onManageClaim={handleManageClaim}
            />
          ))}
        </div>
      </main>
      <Modal
        open={claimDialog !== null}
        onClose={closeClaimDialog}
        closeDisabled={claimDialogPending}
        initialFocusRef={claimEmailInputRef}
        focusKey={claimDialog ? `${claimDialog.action}-${claimDialog.gift.id}` : ''}
        titleId="claim-email-modal-title"
        className="claim-email-modal"
      >
        {claimDialog && (
          <>
            <h3 id="claim-email-modal-title">
              {t(
                claimDialog.action === 'claim'
                  ? claimDialog.claimToken
                    ? 'Update your claim'
                    : 'Claim this gift'
                  : claimDialog.action === 'unclaim'
                    ? claimDialogMaxQuantity === 1
                      ? 'Release claim'
                      : 'Release claimed copies'
                    : 'Manage your claim'
              )}
            </h3>
            {claimDialog.action !== 'unclaim' && !claimDialog.claimToken && (
              <p>{t('Your email address is only used to manage this claim. No email will be sent.')}</p>
            )}
            {claimDialog.action === 'claim' && claimDialog.claimToken && (
              <p>
                {t(
                  claimDialog.claimedQuantity === 1
                    ? 'You currently have 1 copy claimed. Choose the total you want.'
                    : 'You currently have {count} copies claimed. Choose the total you want.',
                  { count: claimDialog.claimedQuantity }
                )}
              </p>
            )}
            <form className="claim-email-modal__form" onSubmit={handleClaimDialogSubmit}>
              {claimDialog.action !== 'unclaim' && !claimDialog.claimToken && (
                <label>
                  {t('Email address')}
                  <input
                    ref={claimEmailInputRef}
                    type="email"
                    name="email"
                    autoComplete="email"
                    maxLength={255}
                    required
                    value={claimEmail}
                    onChange={(event) => setClaimEmail(event.target.value)}
                  />
                </label>
              )}
              {showClaimQuantity && (
                <div className="claim-email-modal__quantity">
                  <span>{t(claimQuantityLabel)}</span>
                  {showClaimQuantityButtons ? (
                    <div
                      className="claim-email-modal__quantity-options"
                      role="group"
                      aria-label={t(claimQuantityLabel)}
                    >
                      {Array.from(
                        {
                          length: Math.min(
                            10,
                            claimDialogMaxQuantity - claimDialogMinQuantity + 1
                          ),
                        },
                        (_, index) => claimDialogMinQuantity + index
                      ).map((quantity) => (
                          <button
                            key={quantity}
                            type="button"
                            className={
                              Number(claimAmount) === quantity
                                ? 'claim-email-modal__quantity-option claim-email-modal__quantity-option--active'
                                : 'claim-email-modal__quantity-option'
                            }
                            aria-pressed={Number(claimAmount) === quantity}
                            onClick={() => setClaimAmount(String(quantity))}
                          >
                            {quantity}
                          </button>
                        ))}
                    </div>
                  ) : (
                    showClaimQuantityInput && (
                      <input
                        type="number"
                        name="quantity"
                        aria-label={t(claimQuantityLabel)}
                        min={claimDialogMinQuantity}
                        max={claimDialogMaxQuantity}
                        step="1"
                        required
                        value={claimAmount}
                        onChange={(event) => setClaimAmount(event.target.value)}
                      />
                    )
                  )}
                </div>
              )}
              {claimDialogError && <p className="form-error">{claimDialogError}</p>}
              <div className="gift-form__actions">
                <button type="button" onClick={closeClaimDialog} disabled={claimDialogPending}>
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={claimDialogPending || claimAmountUnchanged}
                >
                  {claimDialogPending
                    ? t('Loading…')
                    : t(
                        claimDialog.action === 'claim' && claimDialog.claimToken
                          ? 'Update claim'
                          : claimDialog.action === 'claim'
                            ? 'Claim'
                            : claimDialog.action === 'unclaim'
                              ? claimDialogMaxQuantity === 1
                                ? 'Release claim'
                                : 'Release copies'
                              : 'Continue'
                      )}
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>
    </div>
  )
}

export default PublicWishlistPage
