import { previewContent } from "../preview-content.mjs";
export function collageFixture() {
  const content = previewContent();
  content.gallery = [[800,600],[600,900],[700,700],[1200,600],[600,800],[900,600],[600,900],[1200,675]].map(([imageWidth,imageHeight],index)=>({
    id:`collage-${index}`,name:`Photograph ${index+1}`,credit:`Photographer ${index+1}`,
    image:`/collage-fixture/${index}.svg`,imageWidth,imageHeight,order:index,
    events:["event-1"],artists:["artist-1"],posts:["post-1"],
    ...(index===7?{video:"https://player.vimeo.com/video/123"}:{}),
  }));
  content.gallery.push({id:"video",name:"Video without poster",video:"https://www.youtube-nocookie.com/embed/abcdefghijk",order:8});
  content.gallery.push({id:"cover",name:"Cover only",galleryVisible:false,image:"/never-shown.webp",order:-1});
  content.events.push({...content.events[0],id:"event-2",slug:"long-event",name:"A very long evening of independent electronic music with friends across Colorado and beyond"});
  content.posts.push({...content.posts[0],id:"post-2",slug:"second-post",name:"Notes from the dance floor"});
  content.artists.push({...content.artists[0],id:"artist-2",slug:"second-artist",name:"Fern Frequency"});
  Object.assign(content.gallery[0], {events:["event-1","event-2","missing-event"],posts:["post-1","post-2"],artists:["artist-1","artist-2"]});
  Object.assign(content.gallery[1], {events:[],posts:[],artists:[]});
  return content;
}
