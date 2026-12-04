import { useModelingLocale } from "./i18n.js";
import { reducedMotion } from "./motion.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useViewport } from "@xyflow/react";
import { LockKeyhole, MousePointer2 } from "lucide-react";
import {
  receiveInteractionPreview,
  visibleInteractionNodes,
  type DiagramDocument,
  type InteractionPreview,
} from "@scalengi/modeling-core";
import type {
  DiagramAccess,
  DiagramPresence,
  RemoteDiagramInteraction,
} from "./collaboration.js";
const EMPTY_INTERACTIONS: readonly RemoteDiagramInteraction[] = [];
const safeColor = (value: string) =>
  /^#[0-9a-f]{6}$/i.test(value) ? value : "#6366f1";

function FluidCursor({
  x,
  y,
  name,
  color,
  viewportKey,
}: {
  x: number;
  y: number;
  name: string;
  color: string;
  viewportKey: string;
}) {
  const { t } = useModelingLocale();
  const arrow = useRef<HTMLDivElement>(null),
    label = useRef<HTMLDivElement>(null);
  const position = useRef({ x, y, bx: x, by: y, viewportKey });
  useEffect(() => {
    const reduced = reducedMotion(arrow.current);
    let frame = 0,
      last = performance.now();
    const draw = (now: number) => {
      const p = position.current;
      const snap = reduced || p.viewportKey !== viewportKey;
      const dt = Math.min(64, now - last);
      last = now;
      const a = snap ? 1 : 1 - Math.exp(-dt / 24),
        b = snap ? 1 : 1 - Math.exp(-dt / 65);
      p.x += (x - p.x) * a;
      p.y += (y - p.y) * a;
      p.bx += (x - p.bx) * b;
      p.by += (y - p.by) * b;
      p.viewportKey = viewportKey;
      if (arrow.current)
        arrow.current.style.transform = `translate3d(${p.x}px,${p.y}px,0)`;
      if (label.current)
        label.current.style.transform = `translate3d(${p.bx + 17}px,${p.by + 22}px,0)`;
      if (
        Math.abs(x - p.bx) +
          Math.abs(y - p.by) +
          Math.abs(x - p.x) +
          Math.abs(y - p.y) >
        0.2
      )
        frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [x, y, viewportKey]);
  return (
    <div aria-label={t("Curseur de {0}", { "0": name })}>
      <div
        ref={arrow}
        className="sd-peer-arrow"
        style={{
          color,
          transform: `translate3d(${position.current.x}px,${position.current.y}px,0)`,
        }}
      >
        <MousePointer2
          size={25}
          fill={color}
          stroke="white"
          strokeWidth={1.5}
        />
      </div>
      <div
        ref={label}
        className="sd-peer-name"
        style={{
          background: color,
          transform: `translate3d(${position.current.bx + 17}px,${position.current.by + 22}px,0)`,
        }}
      >
        {name}
      </div>
    </div>
  );
}

type PresenceProps = {
  peers: readonly DiagramPresence[];
  document: DiagramDocument;
  interactions?: readonly RemoteDiagramInteraction[];
  access?: DiagramAccess;
};

export function RemotePresence(props: PresenceProps) {
  // No overlay means no viewport subscription and no document traversal.
  if (
    !props.peers.length &&
    !props.interactions?.length &&
    !props.access?.locks?.length
  )
    return null;
  return <PresenceLayer {...props} />;
}

function PresenceLayer({
  peers,
  document,
  interactions = EMPTY_INTERACTIONS,
  access,
}: PresenceProps) {
  const { t } = useModelingLocale();
  const viewport = useViewport();
  const nodesById = useMemo(
    () => new Map(document.nodes.map((node) => [node.id, node])),
    [document.nodes],
  );
  const edgesById = useMemo(
    () => new Map(document.edges.map((edge) => [edge.id, edge])),
    [document.edges],
  );
  const locksById = useMemo(
    () => new Map(access?.locks?.map((lock) => [lock.elementId, lock])),
    [access?.locks],
  );
  const selections = useMemo(
    () =>
      peers.map((peer) =>
        (peer.selectedElementIds ?? []).flatMap((id) => {
          const node = nodesById.get(id);
          return node && locksById.get(id)?.ownerSessionId !== peer.sessionId
            ? [node]
            : [];
        }),
      ),
    [peers, nodesById, locksById],
  );
  const edgeTags = useMemo(() => {
    const tags = new Map<
      string,
      { name: string; color: string; locked: boolean }[]
    >();
    for (const peer of peers)
      for (const id of peer.selectedElementIds ?? []) {
        if (
          !edgesById.has(id) ||
          peer.sessionId === locksById.get(id)?.ownerSessionId
        )
          continue;
        const viewers = tags.get(id) ?? [];
        viewers.push({ name: peer.name, color: peer.color, locked: false });
        tags.set(id, viewers);
      }
    for (const lock of locksById.values()) {
      if (!edgesById.has(lock.elementId)) continue;
      const viewers = tags.get(lock.elementId) ?? [];
      viewers.push({ name: lock.ownerName, color: lock.color, locked: true });
      tags.set(lock.elementId, viewers);
    }
    return [...tags].map(([id, viewers]) => ({
      edge: edgesById.get(id)!,
      viewers,
    }));
  }, [peers, edgesById, locksById]);
  const cache = useRef(new Map<string, InteractionPreview>());
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const connected = new Set(interactions.map((peer) => peer.sessionId));
    for (const id of cache.current.keys())
      if (!connected.has(id)) cache.current.delete(id);
    for (const peer of interactions) {
      try {
        cache.current.set(
          peer.sessionId,
          receiveInteractionPreview(
            cache.current.get(peer.sessionId),
            peer.interaction,
            document,
            performance.now(),
          ),
        );
      } catch {
        /* Invalid ephemeral payloads never alter the document. */
      }
    }
    setNow(performance.now());
  }, [interactions, document]);
  useEffect(() => {
    if (!interactions.length) return;
    const timer = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(timer);
  }, [interactions.length]);
  const rectangle = (node: {
    position: { x: number; y: number };
    size: { width: number; height: number };
  }) => ({
    left: viewport.x + node.position.x * viewport.zoom - 3,
    top: viewport.y + node.position.y * viewport.zoom - 3,
    width: node.size.width * viewport.zoom + 6,
    height: node.size.height * viewport.zoom + 6,
  });
  return (
    <div className="sd-presence-layer">
      {peers.flatMap((peer, index) =>
        selections[index]!.map((node) => (
          <div
            key={`${peer.sessionId}:${node.id}`}
            className="sd-peer-selection"
            style={{ ...rectangle(node), borderColor: safeColor(peer.color) }}
          >
            <span
              className="sd-peer-tag"
              style={{
                background: safeColor(peer.color),
                top: -24 - index * 23,
              }}
            >
              {peer.name}
            </span>
          </div>
        )),
      )}
      {access?.locks?.map((lock) => {
        const node = nodesById.get(lock.elementId);
        return node ? (
          <div
            key={lock.elementId}
            className="sd-peer-selection is-locked"
            style={{ ...rectangle(node), borderColor: safeColor(lock.color) }}
          >
            <span
              className="sd-peer-tag"
              style={{ background: safeColor(lock.color) }}
            >
              <LockKeyhole size={12} />
              {lock.ownerName} {t("· édition verrouillée")}
            </span>
          </div>
        ) : null;
      })}
      {edgeTags.flatMap(({ edge, viewers }) => {
        const source = nodesById.get(edge.sourceNodeId),
          target = nodesById.get(edge.targetNodeId);
        if (!source || !target) return [];
        return viewers.map((viewer, index) => (
          <span
            key={`${edge.id}:${index}`}
            className="sd-peer-tag sd-edge-peer"
            style={{
              left:
                viewport.x +
                ((source.position.x +
                  source.size.width / 2 +
                  target.position.x +
                  target.size.width / 2) /
                  2) *
                  viewport.zoom,
              top:
                viewport.y +
                ((source.position.y +
                  source.size.height / 2 +
                  target.position.y +
                  target.size.height / 2) /
                  2) *
                  viewport.zoom +
                index * 24,
              background: safeColor(viewer.color),
            }}
          >
            {viewer.locked && <LockKeyhole size={12} />} {viewer.name}
          </span>
        ));
      })}
      {interactions.flatMap((peer) => {
        const preview = cache.current.get(peer.sessionId);
        return preview
          ? visibleInteractionNodes(preview, document, now).map((node) => (
              <div
                key={`preview:${peer.sessionId}:${node.id}`}
                aria-label={t("Déplacement de {0}", { "0": peer.name })}
                className="sd-peer-preview"
                style={{
                  ...rectangle(node),
                  borderColor: safeColor(peer.color),
                  background: `${safeColor(peer.color)}15`,
                }}
              >
                <span
                  className="sd-peer-tag"
                  style={{ background: safeColor(peer.color) }}
                >
                  {peer.name}
                </span>
              </div>
            ))
          : [];
      })}
      {peers
        .filter(
          (peer) =>
            peer.cursor &&
            Number.isFinite(peer.cursor.x) &&
            Number.isFinite(peer.cursor.y),
        )
        .map((peer) => (
          <FluidCursor
            key={peer.sessionId}
            name={peer.name}
            color={safeColor(peer.color)}
            x={viewport.x + peer.cursor!.x * viewport.zoom}
            y={viewport.y + peer.cursor!.y * viewport.zoom}
            viewportKey={`${viewport.x}:${viewport.y}:${viewport.zoom}`}
          />
        ))}
    </div>
  );
}
