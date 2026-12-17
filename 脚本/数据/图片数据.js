import { taskContent } from './教程数据.js?v=avif-assets-1';

// 从教程实际展示的图片生成查看器清单。
export const taskCarouselImages = Object.fromEntries(
    Object.entries(taskContent).map(([id, content]) => [
        id, (content.slides || []).filter(slide => slide.image).map(slide => slide.image)
    ]).filter(([, images]) => images.length)
);
