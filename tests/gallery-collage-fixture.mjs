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
  return content;
}
