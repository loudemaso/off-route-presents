import fixture from "./tests/fixture.json" with {type:"json"};
export function previewContent() {
 const content = structuredClone(fixture.content);
 for(const kind of ["events","artists","posts"]) for(const item of content[kind]) item.image = "/Resources/Placeholders/forest-dance-floor.webp";
 content.gallery = ["forest-dance-floor", "at-the-decks", "inside-the-booth", "season/copper-latch", "season/fern-frequency", "season/juniper-static"].map((file,index) => ({id:`photo-${index}`,name:`Live music photograph ${index+1}`,image:`/Resources/Placeholders/${file}.webp`,alt:`Live music photograph ${index+1}`,credit:"Off Route preview",events:["event-1"],artists:["artist-1"],posts:["post-1"],order:index}));
 return content;
}
