import type { Message } from '../engine/types';
import type { Role } from '../engine/types';

const ROLE_LABEL: Record<Role, string> = {
  client: 'Client',
  me: 'Me (I wrote it)',
  ignored: 'Ignore',
  unknown: 'Not sure yet',
};

const ROLE_OPTIONS: Role[] = ['client', 'me', 'ignored', 'unknown'];

export interface SpeakerMapProps {
  messages: Message[];
  roles: Record<string, Role>;
  onChange: (speaker: string, role: Role) => void;
  onApply: () => void;
  dirty: boolean;
}

export function SpeakerMap({ messages, roles, onChange, onApply, dirty }: SpeakerMapProps) {
  const speakers = Array.from(
    new Set(messages.map((message) => message.speaker).filter((name) => name.length > 0)),
  );
  if (speakers.length === 0) {
    return null;
  }

  return (
    <section className="panel speaker-map" aria-labelledby="speaker-map-heading">
      <div className="panel-header">
        <h3 id="speaker-map-heading" className="panel-title">
          Who said what?
        </h3>
        <span className="field-label-sm">Only client messages can be quoted (I9)</span>
      </div>
      <p className="empty-hint">
        Mark each speaker. Only lines written by the client are used for verified quotes; your own
        replies and ignored messages are excluded.
      </p>
      <ul className="speaker-list">
        {speakers.map((speaker) => {
          const id = `speaker-role-${encodeURIComponent(speaker)}`;
          const value = roles[speaker] ?? 'unknown';
          return (
            <li key={speaker} className="speaker-row">
              <span className="speaker-name" title={speaker}>
                {speaker}
              </span>
              <label className="sr-only" htmlFor={id}>
                Role for {speaker}
              </label>
              <select
                id={id}
                className="select-control"
                value={value}
                onChange={(event) => onChange(speaker, event.target.value as Role)}
              >
                {ROLE_OPTIONS.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABEL[role]}
                  </option>
                ))}
              </select>
            </li>
          );
        })}
      </ul>
      <div className="speaker-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onApply}>
          Apply speaker roles
        </button>
        {dirty ? (
          <span className="field-label-sm" role="status">
            Roles changed; apply to re-check quotes.
          </span>
        ) : null}
      </div>
    </section>
  );
}
