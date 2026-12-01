import { Button } from './index'

const inviteRewardCrystals = 3

export function InviteShareButton({ onClick }: { onClick: () => void }) {
  return <div className="invite-share">
    <Button secondary onClick={onClick}>
      <span>Поделиться с другом</span>
      <span className="invite-share-reward">+{inviteRewardCrystals} <span aria-label="кристаллы" role="img">💎</span></span>
    </Button>
    <p className="small muted">За регистрацию друга</p>
  </div>
}
