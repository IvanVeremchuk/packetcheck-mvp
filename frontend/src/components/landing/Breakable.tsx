import { Fragment } from "react";

/**
 * A command or path with the places where a narrow screen may break it: after a slash, a backslash,
 * or a dash inside a word. An option such as -File stays in one piece. Nothing is added to the text,
 * so copying it by hand still gives the exact command.
 */
export default function Breakable({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((word, w) =>
        /^-{1,2}\w+$/.test(word) ? (
          <span key={w} style={{ whiteSpace: "nowrap" }}>{word}</span>
        ) : (
          <Fragment key={w}>
            {word.split(/(?<=[/\\]|\w-)(?=\w)/).map((part, i) => (
              <Fragment key={i}>
                {i > 0 ? <wbr /> : null}
                {part}
              </Fragment>
            ))}
          </Fragment>
        ),
      )}
    </>
  );
}
