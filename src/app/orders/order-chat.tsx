import type { ChatMessage } from "@/modules/custom-order";
import { ChatForm, ChatRefresh } from "./chat-form";

const when = (d: Date) =>
  new Intl.DateTimeFormat("mn-MN", { timeZone: "Asia/Ulaanbaatar", dateStyle: "short", timeStyle: "short" }).format(d);

const who = (m: ChatMessage) => (m.from === "me" ? "Та" : m.from === "baker" ? "Тогооч" : m.senderName);

/** The order's chat, shared by the customer and тогооч pages. `open` is false once it is read-only. */
export function OrderChat({ code, messages, open }: { code: string; messages: ChatMessage[]; open: boolean }) {
  return (
    <section className="mt-6" aria-labelledby="chat-title">
      <h2 id="chat-title" className="font-semibold">
        Чат
      </h2>
      {messages.length === 0 ? (
        <p className="mt-2 text-sm text-stone-500">Загвар, хүргэлтийн нарийн зүйлийг энд ярилцана.</p>
      ) : (
        <ol className="mt-3 space-y-3" data-testid="chat-thread">
          {messages.map((m) => (
            <li key={m.id} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`} data-testid="chat-message">
              <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${m.from === "me" ? "bg-amber-100" : "border border-stone-200 bg-white"}`}>
                <p className="text-xs text-stone-500">
                  {who(m)} · {when(m.createdAt)}
                </p>
                {m.body && <p className="mt-0.5 whitespace-pre-line break-words">{m.body}</p>}
                {m.imageKeys.length > 0 && (
                  <ul className="mt-2 grid grid-cols-3 gap-1.5">
                    {m.imageKeys.map((key) => (
                      <li key={key}>
                        {/* Plain <img>: private photo, see order-summary.tsx. */}
                        <a href={`/orders/media/${key}`} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/orders/media/${key}`} alt="Чатын зураг" className="aspect-square w-24 rounded object-cover" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {open ? (
        <>
          <ChatForm code={code} />
          <ChatRefresh />
        </>
      ) : (
        <p className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-600" data-testid="chat-closed">
          Захиалга хаагдсанаас хойш 7 хоног өнгөрсөн тул чат зөвхөн уншигдана.
        </p>
      )}
    </section>
  );
}
