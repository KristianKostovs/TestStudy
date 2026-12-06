import type { Metadata } from "next";
import PythonCourseClient from "./PythonCourseClient";

const origin = "https://python-framework-quest.leafy-slug-3142.chatgpt.site";
const title = "Python 框架基础十关 | 测试能力修炼场";
const description = "沿用课前积木的库存 Runner，逐关练习 pytest 的失败定位、参数化、重跑、fixture 和接口回归。";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: "website", images: [`${origin}/og.png`] },
  twitter: { card: "summary_large_image", title, description, images: [`${origin}/og.png`] },
};

export default function PythonFrameworkCoursePage() {
  return <PythonCourseClient />;
}
