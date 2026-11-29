import React, { useRef } from "react";
import { PageEnter } from "../components/primitives";
import { consumeBootHandoff } from "./bootRoute.js";

/** `PageEnter` do app: logo depois da casca da sessão não roda o fade de novo (já havia página na tela). */
export function BootAwarePageEnter(props) {
  const instant = useRef(null);
  if (instant.current === null) instant.current = consumeBootHandoff();
  return <PageEnter {...props} instant={instant.current} />;
}
