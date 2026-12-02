import { memo } from 'react';
import type { CrowdReaction } from '../types/wiber';

interface CrowdFeedProps {
  reactions: CrowdReaction[];
  hidden?: boolean;
}

export const CrowdFeed = memo(function CrowdFeed({ reactions, hidden }: CrowdFeedProps) {
  if (hidden || reactions.length === 0) return null;

  return (
    <aside className="crowd-feed" aria-live="polite">
      {reactions.map((item) => (
        <div key={item.id} className={`reaction-pill tone-${item.tone}`}>
          {item.text}
        </div>
      ))}
    </aside>
  );
});
