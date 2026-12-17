import type { ReactNode } from 'react';

export type Tile = { label: string; value: ReactNode; detail?: ReactNode };

/** A row of stat tiles: label above, value below (proportional figures). */
export function StatTiles({ tiles, label }: { tiles: Tile[]; label: string }) {
  return (
    <dl className="stat-tiles" aria-label={label}>
      {tiles.map((tile) => (
        <div className="stat-tile" key={tile.label}>
          <dt>{tile.label}</dt>
          <dd>
            <span className="stat-value">{tile.value}</span>
            {tile.detail ? <span className="stat-detail">{tile.detail}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
