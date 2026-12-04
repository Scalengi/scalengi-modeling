import { useLayoutEffect, useRef, useState } from "react";

type Callbacks = Record<string, (...args: never[]) => unknown>;

/**
 * Same functions with an identity that never changes, each one calling the
 * latest version passed in. Only for actions run from event handlers: a value
 * read during render, such as `canEdit`, must keep its own dependencies.
 * The set of names is fixed by the first render.
 */
export function useStableCallbacks<T extends Callbacks>(callbacks: T): T {
  const latest = useRef(callbacks);
  useLayoutEffect(() => {
    latest.current = callbacks;
  });
  const [stable] = useState(() => {
    const result: Record<string, unknown> = {};
    for (const name of Object.keys(callbacks))
      result[name] = (...args: never[]) => latest.current[name]!(...args);
    return result as T;
  });
  return stable;
}
