const inviteRewardCrystals = 3

export function InviteShareButton({ onClick }: { onClick: () => void }) {
  return <div className="invite-share">
    <button className="invite-share-button" type="button" onClick={onClick}>
      <span>Поделиться с другом</span>
      <span className="invite-share-reward">+{inviteRewardCrystals} <span aria-label="кристаллы" role="img">💎</span></span>
    </button>
    <p className="small muted">За регистрацию друга по ссылке</p>
  </div>
}
