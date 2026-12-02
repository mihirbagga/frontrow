import { memo, useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquare, Radio, Send, X } from 'lucide-react';

export interface FanChatMessage {
  id: number;
  user: string;
  color: string;
  text: string;
  system?: boolean;
}

interface FanChatFeedProps {
  open: boolean;
  connected: boolean;
  messages: FanChatMessage[];
  onClose: () => void;
  onOpenRoom?: () => void;
  onSendChat?: (text: string) => void;
}

export const FanChatFeed = memo(function FanChatFeed({
  open,
  connected,
  messages,
  onClose,
  onOpenRoom,
  onSendChat,
}: FanChatFeedProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, open]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !onSendChat) return;
    onSendChat(draft.trim());
    setDraft('');
  };

  return (
    <aside className="fan-chat-box" aria-label="Live Audience Chat">
      <div className="fan-chat-header">
        <span className="fan-chat-title">
          <MessageSquare size={12} />
          <span>LIVE ROOM CHAT</span>
        </span>
        <button type="button" className="pip-close-btn" onClick={onClose} title="Hide Chat">
          <X size={12} />
        </button>
      </div>

      <div ref={listRef} className="fan-chat-list">
        {!connected ? (
          <div className="fan-chat-empty">
            <div>Start or join a Live Room to chat live with real people in the crowd.</div>
            {onOpenRoom && (
              <button type="button" className="fan-chat-join-btn" onClick={onOpenRoom}>
                <Radio size={11} />
                <span>Open Live Room</span>
              </button>
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="fan-chat-empty">Live Room active — say hello to the room!</div>
        ) : (
          messages.map((m) =>
            m.system ? (
              <div key={m.id} className="fan-chat-msg is-system">
                <span className="fan-user" style={{ color: m.color }}>
                  @{m.user}
                </span>{' '}
                <span>{m.text}</span>
              </div>
            ) : (
              <div key={m.id} className="fan-chat-msg">
                <span className="fan-user" style={{ color: m.color }}>
                  {m.user}:
                </span>{' '}
                <span className="fan-text">{m.text}</span>
              </div>
            ),
          )
        )}
      </div>

      {onSendChat && (
        <form className="fan-chat-input-row" onSubmit={handleSubmit}>
          <input
            type="text"
            className="fan-chat-input"
            maxLength={90}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message Live Room..."
          />
          <button type="submit" className="fan-chat-send" title="Send message">
            <Send size={12} />
          </button>
        </form>
      )}
    </aside>
  );
});
