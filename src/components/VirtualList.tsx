import { observeWindowOffset, useWindowVirtualizer } from "@tanstack/react-virtual";
import { type ReactNode, type Ref, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";

/** Bis zu dieser Zahl rendert die Liste alle Einträge; darüber nur die sichtbaren */
export const VIRTUALIZE_FROM = 100;

const useIsomorphicLayoutEffect = typeof window === "undefined" ? () => {} : useLayoutEffect;

/** Scrollt zu einem Eintrag, den die Virtualisierung noch nicht gezeichnet hat; ohne sie stehen alle da (null) */
export type VirtualListHandle = { scrollTo: (index: number) => void };

/**
 * Wie observeWindowOffset, liest die Position aber beim Anmelden einmal: TanStack Virtual hört sonst nur auf
 * scroll-Ereignisse, und wer vor der Hydration scrollt, sähe eine leere Liste, bis er weiterscrollt.
 */
const observeCurrentWindowOffset: typeof observeWindowOffset = (instance, cb) => {
  const unsubscribe = observeWindowOffset(instance, cb);
  cb(window.scrollY, false);
  return unsubscribe;
};

/**
 * Liste, die ab VIRTUALIZE_FROM Einträgen virtualisiert (TanStack Virtual am Fenster, weil die Seite scrollt). Auf dem
 * Server und vor der Hydration stehen die ersten Einträge im HTML, damit die Seite ohne JavaScript etwas zeigt.
 */
export function VirtualList<T>({
  items,
  estimateSize,
  getKey,
  render,
  className,
  as: Tag = "ul",
  threshold = VIRTUALIZE_FROM,
  handle,
}: {
  threshold?: number;
  handle?: Ref<VirtualListHandle>;
  items: T[];
  estimateSize: number;
  getKey: (item: T, index: number) => string;
  render: (item: T, index: number) => ReactNode;
  className?: string;
  as?: "ul" | "div";
}) {
  if (items.length < threshold) {
    return (
      <Tag className={className}>
        {items.map((item, index) => (
          <Row key={getKey(item, index)} tag={Tag}>
            {render(item, index)}
          </Row>
        ))}
      </Tag>
    );
  }
  return (
    <Virtualized
      items={items}
      estimateSize={estimateSize}
      getKey={getKey}
      render={render}
      className={className}
      tag={Tag}
      handle={handle}
    />
  );
}

function Row({ tag, children, ...props }: { tag: "ul" | "div"; children: ReactNode } & Record<string, unknown>) {
  return tag === "ul" ? <li {...props}>{children}</li> : <div {...props}>{children}</div>;
}

function Virtualized<T>({
  items,
  estimateSize,
  getKey,
  render,
  className,
  tag: Tag,
  handle,
}: {
  items: T[];
  estimateSize: number;
  getKey: (item: T, index: number) => string;
  render: (item: T, index: number) => ReactNode;
  className?: string;
  tag: "ul" | "div";
  handle?: Ref<VirtualListHandle>;
}) {
  const ref = useRef<HTMLUListElement & HTMLDivElement>(null);
  const [margin, setMargin] = useState(0);
  useIsomorphicLayoutEffect(() => {
    if (ref.current) setMargin(ref.current.getBoundingClientRect().top + window.scrollY);
  }, []);
  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: () => estimateSize,
    overscan: 10,
    scrollMargin: margin,
    initialRect: { width: 1200, height: 1200 },
    observeElementOffset: observeCurrentWindowOffset,
    getItemKey: (index) => getKey(items[index] as T, index),
  });
  useImperativeHandle(handle, () => ({ scrollTo: (index) => virtualizer.scrollToIndex(index, { align: "start" }) }), [
    virtualizer,
  ]);
  return (
    <Tag ref={ref} className={className} style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
      {virtualizer.getVirtualItems().map((row) => (
        <Row
          key={row.key as string}
          tag={Tag}
          data-index={row.index}
          ref={virtualizer.measureElement}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            transform: `translateY(${row.start - margin}px)`,
          }}
        >
          {render(items[row.index] as T, row.index)}
        </Row>
      ))}
    </Tag>
  );
}
