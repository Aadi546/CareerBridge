export default function Feedback({ loading, error, retry }) {
  if (loading) return <p className="loading" role="status">Loading…</p>;
  if (error) return <div className="error" role="alert">{error}{retry && <button className="secondary" onClick={retry}>Try again</button>}</div>;
  return null;
}
