import StarRating from './StarRating'
import GiftImage from './GiftImage'
import { GiftIcon, LockIcon, UndoIcon, ExternalLinkIcon } from './Icons'
import { formatPrice } from '../formatPrice'
import { useI18n } from '../i18n'

function PublicGiftCard({ gift, currency, decimalSeparator, showBackgroundPattern, onClaim, onUnclaim, onManageClaim }) {
  const { t } = useI18n()
  const lastSpace = gift.title.lastIndexOf(' ')
  const titleHead = lastSpace === -1 ? '' : gift.title.slice(0, lastSpace + 1)
  const titleTail = lastSpace === -1 ? gift.title : gift.title.slice(lastSpace + 1)

  const claimedCount = gift.claimed_count ?? 0
  const fullyClaimed = Boolean(gift.fully_claimed)
  const isOwnClaim = claimedCount > 0 && Boolean(localStorage.getItem(`wilik-claim-${gift.id}`))
  const ownClaimQuantity = Number(localStorage.getItem(`wilik-claim-quantity-${gift.id}`) || 1)
  const canClaimMore = gift.quantity == null || claimedCount < gift.quantity

  const classNames = ['gift-card']
  if (gift.url) classNames.push('gift-card--clickable')
  if (fullyClaimed) classNames.push('gift-card--fully-claimed')
  if (showBackgroundPattern) classNames.push('gift-card--pattern')

  // Claiming and releasing stay distinct actions so that a typo while trying to
  // release a claim can never silently create an unwanted extra one.
  let icon, visibleText, tooltip, clickable, handleClick
  if (isOwnClaim) {
    icon = <UndoIcon />
    visibleText = t(ownClaimQuantity === 1 ? 'Release claim' : 'Release claimed copies')
    tooltip = visibleText
    clickable = true
    handleClick = () => onUnclaim(gift)
  } else if (gift.quantity === 1) {
    // quantity=1 behaves exactly as it always has -- same text, same tooltip, same click
    if (claimedCount > 0) {
      icon = <LockIcon />
      visibleText = t('Gift claimed')
      tooltip = t('Gift claimed — click to unclaim')
      clickable = true
      handleClick = () => onUnclaim(gift)
    } else {
      icon = <GiftIcon />
      visibleText = t('Get this gift')
      tooltip = t('Get this gift')
      clickable = true
      handleClick = () => onClaim(gift)
    }
  } else if (fullyClaimed) {
    icon = <LockIcon />
    visibleText =
      gift.quantity != null
        ? t('Fully claimed ({count} of {quantity})', { count: claimedCount, quantity: gift.quantity })
        : t('Fully claimed')
    tooltip = visibleText
    clickable = false
    handleClick = undefined
  } else {
    icon = <GiftIcon />
    if (claimedCount === 0) {
      visibleText = t('Get this gift')
    } else if (gift.quantity != null) {
      visibleText = t('Also get this gift ({count} of {quantity} claimed)', {
        count: claimedCount,
        quantity: gift.quantity,
      })
    } else {
      visibleText = t('Also get this gift ({count} claimed)', { count: claimedCount })
    }
    tooltip = visibleText
    clickable = true
    handleClick = () => onClaim(gift)
  }

  // only relevant once quantity allows more than one claim -- at quantity=1 the main
  // button already covers "recognize my claim from another device" on its own
  const showManageClaimLink = gift.quantity !== 1 && claimedCount > 0 && !isOwnClaim

  return (
    <div className="gift-card-wrapper">
      <div
        className={classNames.join(' ')}
        onClick={gift.url ? () => window.open(gift.url, '_blank', 'noopener,noreferrer') : undefined}
      >
        <GiftImage gift={gift} />
        <div className="gift-card__body">
          {(gift.label || gift.brand) && (
            <p className="gift-card__eyebrow">
              {gift.label && <span className="gift-card__label">{gift.label}</span>}
              {gift.label && gift.brand && <span className="gift-card__eyebrow-sep">·</span>}
              {gift.brand && <span className="gift-card__brand">{gift.brand}</span>}
            </p>
          )}
          <h3>
            {titleHead}
            <span className="gift-card__title-tail">
              {titleTail}
              {gift.url && <ExternalLinkIcon className="gift-card__link-icon" />}
            </span>
          </h3>
          <p className="gift-card__quantity">
            {gift.quantity == null ? t('Wanted: unlimited') : t('Wanted: {count}', { count: gift.quantity })}
          </p>
          {claimedCount > 0 && (
            <p className="gift-card__claim-status">
              {gift.quantity === 1
                ? t('This gift has already been claimed')
                : gift.quantity == null
                  ? claimedCount === 1
                    ? t('One copy is already claimed')
                    : t('{count} copies are already claimed', { count: claimedCount })
                  : fullyClaimed
                    ? t('All {count} wanted copies are already claimed', { count: gift.quantity })
                    : claimedCount === 1
                      ? t('One of {total} wanted copies is already claimed', { total: gift.quantity })
                      : t('{claimed} of {total} wanted copies are already claimed', {
                          claimed: claimedCount,
                          total: gift.quantity,
                        })}
            </p>
          )}
          {gift.options && (
            <span className="gift-card__options">
              {gift.options
                .split(';')
                .map((option) => option.trim())
                .filter(Boolean)
                .map((option, index) => (
                  <span key={index} className="gift-card__option-badge">
                    {option}
                  </span>
                ))}
            </span>
          )}
          {gift.description && (
            <p className="gift-card__desc" title={gift.description}>
              {gift.description}
            </p>
          )}
          {(gift.price != null || gift.rating != null) && (
            <div className="gift-card__footer">
              {gift.price != null && (
                <span className="gift-price">{formatPrice(gift.price, gift.currency ?? currency, decimalSeparator)}</span>
              )}
              {gift.rating != null && <StarRating value={gift.rating} onChange={() => {}} readOnly />}
            </div>
          )}
        </div>
        <button
          type="button"
          className={fullyClaimed ? 'gift-card__claim-rail gift-card__claim-rail--claimed' : 'gift-card__claim-rail'}
          aria-label={tooltip}
          title={tooltip}
          disabled={!clickable}
          onClick={
            clickable
              ? (event) => {
                  event.stopPropagation()
                  handleClick()
                }
              : undefined
          }
        >
          {icon}
          {visibleText}
        </button>
      </div>
      {showManageClaimLink && (
        <button
          type="button"
          className="gift-card__manage-claim"
          onClick={(event) => {
            event.stopPropagation()
            onManageClaim(gift)
          }}
        >
          {t('Already claimed this? Manage your claim')}
        </button>
      )}
      {isOwnClaim && canClaimMore && (
        <button
          type="button"
          className="gift-card__manage-claim"
          onClick={(event) => {
            event.stopPropagation()
            onClaim(gift)
          }}
        >
          {t('Claim more copies')}
        </button>
      )}
    </div>
  )
}

export default PublicGiftCard
