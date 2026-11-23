import type { ComponentProps } from "react";
import { cardClass } from "./styles";

export function Card({ className = "", ...rest }: ComponentProps<"div">) {
  return <div className={`${cardClass} ${className}`.trim()} {...rest} />;
}
