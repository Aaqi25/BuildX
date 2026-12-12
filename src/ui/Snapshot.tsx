import { buildSnapshotMarkdown, buildSnapshotText, createSnapshot } from '../engine/snapshot';
import type { Brief } from '../engine/types';
import { buildExportFilename, triggerFileDownload } from '../storage/export';
import { CopyButton } from './CopyButton';

export interface SnapshotProps {
  brief: Brief | null;
  onSaveSnapshot: (updatedBrief: Brief, version: number) => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (message: string) => void;
}

/**
 * Agreement Snapshot panel (Section 5 F11):
 * Live snapshot ending with "Reply YES if this matches.", versioned snapshots (v1, v2, ...),
 * copy text/Markdown, and export .txt/.md.
 */
export function Snapshot({ brief, onSaveSnapshot, onCopyText, onNotify }: SnapshotProps) {
  if (!brief) {
    return (
      <section className="panel" aria-labelledby="snapshot-heading">
        <h2 id="snapshot-heading" className="panel-title">
          Agreement Snapshot
        </h2>
        <p className="empty-hint">
          Generate a brief to preview and version an Agreement Snapshot for client confirmation.
        </p>
      </section>
    );
  }

  const snapshotText = buildSnapshotText(brief);
  const snapshotMarkdown = buildSnapshotMarkdown(brief);
  const nextVersion =
    brief.snapshots.reduce((max, s) => (s.version > max ? s.version : max), 0) + 1;

  function handleSaveVersion() {
    if (!brief) return;
    const { entry, brief: updatedBrief } = createSnapshot(brief);
    onSaveSnapshot(updatedBrief, entry.version);
  }

  function handleExportTxt() {
    if (!brief) return;
    const filename = buildExportFilename(`${brief.name ?? 'quotetrail'}-snapshot`, 'txt');
    triggerFileDownload(filename, snapshotText, 'text/plain;charset=utf-8');
    onNotify(`Exported ${filename}`);
  }

  function handleExportMd() {
    if (!brief) return;
    const filename = buildExportFilename(`${brief.name ?? 'quotetrail'}-snapshot`, 'md');
    triggerFileDownload(filename, snapshotMarkdown, 'text/markdown;charset=utf-8');
    onNotify(`Exported ${filename}`);
  }

  return (
    <section className="panel" aria-labelledby="snapshot-heading">
      <div className="panel-header">
        <h2 id="snapshot-heading" className="panel-title">
          Agreement Snapshot
        </h2>
        <div className="item-card-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveVersion}>
            Save snapshot (v{nextVersion})
          </button>
          <CopyButton
            label="Copy text"
            className="btn btn-secondary btn-sm"
            onCopy={() => onCopyText(snapshotText, 'Agreement Snapshot')}
          />
          <CopyButton
            label="Copy Markdown"
            className="btn btn-secondary btn-sm"
            onCopy={() => onCopyText(snapshotMarkdown, 'Agreement Snapshot (Markdown)')}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Export snapshot .txt"
            onClick={handleExportTxt}
          >
            Export .txt
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="Export snapshot .md"
            onClick={handleExportMd}
          >
            Export .md
          </button>
        </div>
      </div>

      <label htmlFor="snapshot-preview-textarea" className="sr-only">
        Agreement Snapshot text
      </label>
      <textarea
        id="snapshot-preview-textarea"
        readOnly
        className="snapshot-pre"
        data-testid="snapshot-preview"
        rows={Math.min(12, Math.max(5, snapshotText.split('\n').length + 1))}
        value={snapshotText}
      />
      <p className="field-label-sm" style={{ marginTop: '6px', marginBottom: 0 }}>
        Closing confirmation line: <strong>Reply YES if this matches.</strong>
      </p>

      {brief.snapshots.length > 0 ? (
        <div className="brief-section">
          <h3 className="panel-title" style={{ marginBottom: '8px' }}>
            Saved versions ({brief.snapshots.length})
          </h3>
          <ul className="snapshot-history-list">
            {[...brief.snapshots].reverse().map((entry) => (
              <li key={`snap-v${entry.version}-${entry.at}`} className="snapshot-version-card">
                <div className="snapshot-version-header">
                  <div>
                    <strong>v{entry.version}</strong>{' '}
                    <span className="field-label-sm" style={{ display: 'inline' }}>
                      {entry.at}
                    </span>
                  </div>
                  <CopyButton
                    label={`Copy v${entry.version}`}
                    className="btn btn-ghost btn-sm"
                    onCopy={() => onCopyText(entry.text, `Snapshot v${entry.version}`)}
                  />
                </div>
                <pre className="snapshot-pre">{entry.text}</pre>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
