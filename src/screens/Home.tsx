export function Home({ onDefuser, onExpert }: { onDefuser(): void; onExpert(): void }) {
  return (
    <main className="menu">
      <div className="menu-card">
        <p className="menu-kicker">SECTION D · 1974</p>
        <h1>Bombe Coop</h1>
        <p className="menu-lead">Un joueur voit la bombe. L'autre a le manuel. Parlez-vous.</p>
        <div className="menu-actions">
          <button className="btn btn-primary" onClick={onDefuser}>
            Je suis le Démineur
            <small>Je vois la bombe</small>
          </button>
          <button className="btn" onClick={onExpert}>
            Je suis l'Expert
            <small>J'ai le manuel</small>
          </button>
        </div>
      </div>
    </main>
  );
}
