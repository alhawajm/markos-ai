import { readingBlocks } from "@markos/shared-types";

export function ResultCopy({ copy }: { copy: string }) {
  return (
    <div className="result-copy">
      {readingBlocks(copy).map(({ heading, text }, i) => (
        <div key={i}>
          {heading ? <strong dir="auto">{heading}</strong> : null}
          {text ? <p dir="auto">{text}</p> : null}
        </div>
      ))}
    </div>
  );
}
