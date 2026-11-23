import type { ComponentProps } from "react";
import { type ButtonVariant, buttonClass } from "./styles";

type Props = ComponentProps<"button"> & { variant?: ButtonVariant };

export function Button({ variant, className, type = "button", ...rest }: Props) {
  return <button type={type} className={buttonClass(variant, className)} {...rest} />;
}
