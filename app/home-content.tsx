import { people } from "./fields";
import { contentService } from "./content/service";
const portrait = contentService.component("homepage.founder").keys;
import { Editable } from "./site-field";
export function Portrait() {
  return (
    <figure className="instant-print">
      <span className="print-window">
        <Editable field={portrait.photo} />
      </span>
      <figcaption>
        <Editable field={portrait.caption}>
          <svg
            viewBox="0 0 125 48"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <g strokeWidth="3.3">
              <path d="M15 10Q13 22 9 37M5 15C10 5 39 0 36 11C35 16 20 22 14 23C44 15 37 32 19 37C11 40 4 40 5 36" />
              <path d="M39 36L44 19Q42 25 42 29Q50 15 57 19M61 21C59 28 54 39 64 34L71 30C85 26 86 16 78 19C72 21 65 36 75 36Q83 36 91 28" />
              <path d="M64 11l1-2M16 45Q49 39 86 41" strokeWidth="2.6" />
              <path
                d="M107 34C105 28 93 18 100 15Q105 12 108 21C116 5 128 13 107 34Z"
                strokeWidth="2.5"
              />
            </g>
          </svg>
        </Editable>
      </figcaption>
    </figure>
  );
}
function PersonCard({
  contentId,
}: {
  contentId: (typeof people)[number]["id"];
}) {
  const card = contentService.component(contentId);
  const { keys, linkKeys } = card;
  return (
    <article data-component={card.id}>
      <Editable field={keys.photo} />
      <Editable as="h3" field={keys.name} />
      <Editable as="strong" field={keys.role} />
      <Editable as="p" field={keys.bio} />
      <div>
        {linkKeys.map((key) => (
          <Editable key={key} field={key} />
        ))}
      </div>
    </article>
  );
}
export function Collaborators() {
  return (
    <div className="collaborators">
      {people.map((card) => (
        <PersonCard key={card.id} contentId={card.id} />
      ))}
    </div>
  );
}
