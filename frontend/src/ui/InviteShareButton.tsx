import { Button } from './index'

export const inviteRewardCrystals = 3

export function InviteShareButton({ onClick, label = 'Поделиться с другом', compactLabel }: {
  onClick: () => void; label?: string; compactLabel?: string
}) {
  return <div className="invite-share">
    <Button secondary onClick={onClick}>
      <span className={compactLabel ? 'invite-share-full-label' : undefined}>{label}</span>
      {compactLabel && <span className="invite-share-compact-label" aria-hidden="true">{compactLabel}</span>}
      <span className="invite-share-reward">+{inviteRewardCrystals} <span aria-label="кристаллы" role="img">💎</span></span>
    </Button>
  </div>
}
