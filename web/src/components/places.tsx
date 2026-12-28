import type { PlaceItem } from '../lib/place.ts';
import { ArrowIcon } from './icons.tsx';
import { Stars } from './stars.tsx';

/** A list of places: name and area, then the rating (or why there isn't one). */
export function Places({ items }: { items: PlaceItem[] }) {
  return (
    <ul className="prows">
      {items.map((p) => (
        <li key={p.url}>
          <a className="prow" href={p.url}>
            <span className="prow-main">
              <span className="prow-name">{p.name}</span>
              {p.area && <><span className="sr">, </span><span className="prow-sub">{p.area}</span></>}
              {p.extra && <><span className="sr">, </span><span className="prow-extra">{p.extra}</span></>}
            </span>
            <span className="sr">. {p.summary}</span>
            {p.few ? (
              <span className="rrate rrate-few" aria-hidden="true">{p.count}<span>{p.fewNote}</span></span>
            ) : (
              <span className="rrate" aria-hidden="true">
                <span className="rnum">{p.rating}</span><Stars n={p.stars} /><span className="rcount">{p.count}</span>
              </span>
            )}
            <ArrowIcon />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The leading places as cards: rating first, then the name. */
export function Cards({ items }: { items: PlaceItem[] }) {
  return (
    <ul className="cards">
      {items.map((p) => (
        <li key={p.url}>
          <a className="card" href={p.url}>
            {p.few ? (
              <span className="card-few" aria-hidden="true">{p.count}<span>{p.fewNote}</span></span>
            ) : (
              <span className="card-score" aria-hidden="true">
                <span className="card-num">{p.rating}</span>
                <span className="card-stars"><Stars n={p.stars} /><span>{p.count}</span></span>
              </span>
            )}
            <span className="card-foot">
              <span>
                <span className="card-name">{p.name}</span>
                {p.area && <><span className="sr">, </span><span className="card-sub">{p.area}</span></>}
                <span className="sr">. {p.summary}</span>
              </span>
              <ArrowIcon />
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
