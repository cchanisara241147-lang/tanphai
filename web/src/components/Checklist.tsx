import { useApp } from "../state/AppState";

export function Checklist() {
  const { checklist, done, toggleDone } = useApp();
  const count = checklist.filter((it) => done[it.task]).length;

  return (
    <section className="card" id="prep">
      <div className="row-between">
        <h2 className="h2">ต้องทำอะไรตอนนี้</h2>
        <span className="muted small">เสร็จ {count}/{checklist.length}</span>
      </div>
      <ul className="checklist">
        {checklist.map((it) => (
          <li key={it.task}>
            <label className="check">
              <input type="checkbox" checked={!!done[it.task]} onChange={() => toggleDone(it.task)} />
              <span>
                <div className="t">{it.task}</div>
                <div className="w">{it.when}</div>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
