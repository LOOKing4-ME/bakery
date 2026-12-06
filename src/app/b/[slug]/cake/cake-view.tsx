"use client";

import { useEffect, useRef, useState } from "react";
import { CREAM, type LookInput, STAGE, cakeLook } from "@/modules/cake-builder/look";

const ease = "transition-[background,top,left,width,height] duration-[400ms] ease-out motion-reduce:transition-none";

/**
 * The cake in CSS 3D (canvas "4 · Өөрийн торт"): it turns slowly on its own, by finger and by the two buttons.
 * `still` draws it once without motion or controls, as on the order page. Reduced motion: no turning on its own.
 */
export function CakeView({ look, still = false, hint }: { look: Omit<LookInput, "rot">; still?: boolean; hint?: string }) {
  const [rot, setRot] = useState(0.6);
  const drag = useRef<{ x: number; rot: number } | null>(null);
  const auto = !still && !look.cut;

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!drag.current) setRot((r) => (r + (now - last) * 0.0005) % (Math.PI * 2));
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [auto]);

  const { tiers, decos, text } = cakeLook({ ...look, rot });
  const turn = (by: number) => setRot((r) => r + by);

  return (
    <div className="relative">
      <div
        role="img"
        aria-label={`Тортны жишээ дүрслэл${still ? "" : ", хуруугаараа эргүүлнэ"}`}
        onPointerDown={(e) => {
          if (still || look.cut) return;
          drag.current = { x: e.clientX, rot };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => drag.current && setRot(drag.current.rot - (e.clientX - drag.current.x) * 0.012)}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        className={`relative mx-auto h-[220px] w-full max-w-[342px] touch-none select-none overflow-hidden rounded-[28px] bg-surface ${still || look.cut ? "" : "cursor-grab"}`}
      >
        <div className="absolute left-1/2 top-0 h-[220px] -translate-x-1/2" style={{ width: STAGE.w }}>
          <div className="absolute rounded-[50%] bg-line" style={{ left: 41, top: 152, width: 260, height: 48 }} />
          {tiers.map((t, i) => (
            <div key={i}>
              {t.extrude > 0 ? (
                // A heart's side: its outline stacked up, so the side follows the shape.
                Array.from({ length: t.extrude }, (_, j) => (
                  <div key={j} className="absolute" style={{ left: t.left, top: t.bottomTop - j * 2, width: t.w, height: t.eh, background: t.side, clipPath: t.clip }} />
                ))
              ) : (
                <>
                  <div className={`absolute ${ease}`} style={{ left: t.left, top: t.bottomTop, width: t.w, height: t.eh, borderRadius: t.radius, background: t.side, clipPath: t.clip }} />
                  <div className={`absolute ${ease}`} style={{ left: t.left, top: t.bodyTop, width: t.leftW, height: t.bodyH, background: t.side, backgroundSize: `${t.w}px 100%` }} />
                </>
              )}
              {t.rightW > 0 && (
                <div
                  className={`absolute ${ease}`}
                  style={{ left: t.rightX, top: t.bodyTop, width: t.rightW, height: t.bodyH, background: t.side, backgroundSize: `${t.w}px 100%`, backgroundPosition: `${t.rightPos}px 0` }}
                />
              )}
              {t.piping.map((p, j) => (
                <div key={j} className="absolute rounded-full shadow-[inset_-2px_-2px_0_rgb(0_0_0/0.08)]" style={{ left: p.x, top: p.y, width: p.s, height: p.s, background: CREAM }} />
              ))}
              {t.extrude > 0 && <div className="absolute" style={{ left: t.left, top: t.topTop + 2, width: t.w, height: t.eh, background: t.rim, clipPath: t.clip }} />}
              <div
                className={`absolute shadow-[inset_0_-3px_0_rgb(0_0_0/0.06)] ${ease}`}
                style={{ left: t.left, top: t.topTop, width: t.w, height: t.eh, borderRadius: t.radius, background: t.top, clipPath: t.clip }}
              />
              {t.faces && (
                <>
                  {/* A notch: its left wall turns away from the light, its right wall toward it. */}
                  <div
                    className="absolute"
                    style={{ left: t.left, top: t.topTop, width: t.w, height: t.faces.h, background: `linear-gradient(rgb(0 0 0/0.22), rgb(0 0 0/0.22)), ${t.faces.layers}`, clipPath: t.faces.clipL }}
                  />
                  <div className="absolute" style={{ left: t.left, top: t.topTop, width: t.w, height: t.faces.h, background: t.faces.layers, clipPath: t.faces.clipR }} />
                </>
              )}
            </div>
          ))}
          {text && (
            // Plain text, never HTML (SPEC: "бичгийн текстийг HTML болгож гаргахгүй").
            <div className="absolute inset-x-0 scale-y-[0.55] whitespace-nowrap text-center font-extrabold" style={{ top: text.top, fontSize: text.size, color: text.color }}>
              {look.text.trim()}
            </div>
          )}
          {decos.map((d, i) => (
            <div key={i} className="absolute" style={{ left: d.x, top: d.y, width: d.w, height: d.h, borderRadius: d.radius, background: d.background, boxShadow: d.shadow }} />
          ))}
        </div>
        <p className="absolute inset-x-0 bottom-2.5 text-center text-xs text-muted">{hint ?? "Жишээ дүрслэл"}</p>
      </div>
      {!still && !look.cut && (
        <div className="absolute inset-x-2 top-1/2 flex -translate-y-1/2 justify-between">
          {[
            { by: 0.6, label: "Зүүн тийш эргүүлэх", d: "M15 6l-6 6 6 6" },
            { by: -0.6, label: "Баруун тийш эргүүлэх", d: "M9 6l6 6-6 6" },
          ].map((b) => (
            <button key={b.label} type="button" aria-label={b.label} onClick={() => turn(b.by)} className="flex size-11 items-center justify-center rounded-full bg-field/80 text-ink">
              <svg aria-hidden viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={b.d} />
              </svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
