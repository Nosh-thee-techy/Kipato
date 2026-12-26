export function Guide({ message }: { message: string }) {
  return (
    <aside className="guide" aria-live="polite">
      <img src="/art/nia.jpg" alt="Nia, the Kipato guide" />
      <div>
        <p className="guide-name">Nia · your guide</p>
        <p>{message}</p>
      </div>
    </aside>
  );
}
