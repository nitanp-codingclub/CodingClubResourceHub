import type { ResourceDetail } from "@/types/resource";

const detail = (
  id: string,
  title: string,
  author: string,
  tags: string[],
  files: ResourceDetail["files"],
  links: ResourceDetail["links"] = [],
  views = 0,
  savedByCurrentUser = false,
): ResourceDetail => ({
  id,
  title,
  author,
  tags,
  files,
  links,
  views,
  createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  uploader: { name: author, role: "Coding Club member" },
  savedByCurrentUser,
});

export const mockResourceDetails: Record<string, ResourceDetail> = {
  "saved-1": detail("saved-1", "Graph Algorithms - Shortest Path", "Ananya Rao", ["DSA", "Sem 5"], [
    { id: "file-1", name: "Shortest_Path_Notes.pdf", type: "pdf", url: "/mock-files/Shortest_Path_Notes.pdf" },
    { id: "file-2", name: "Complexity_Summary.docx", type: "doc", url: "/mock-files/Complexity_Summary.docx" },
  ], [{ id: "link-1", title: "Dijkstra reference", url: "https://www.geeksforgeeks.org/dijkstras-shortest-path-algorithm-greedy-algo-7/" }], 214, true),
  "saved-2": detail("saved-2", "Dynamic Programming Cheatsheet", "Karthik Reddy", ["DSA", "Interview Prep"], [
    { id: "file-3", name: "DP_Patterns_Cheatsheet.pdf", type: "pdf", url: "/mock-files/DP_Patterns_Cheatsheet.pdf" },
  ], [], 132, true),
  "saved-3": detail("saved-3", "DBMS Normalization Notes", "Sneha Iyer", ["DBMS", "Sem 4"], [
    { id: "file-6", name: "Normalization_Forms.docx", type: "doc", url: "/mock-files/Normalization_Forms.docx" },
    { id: "file-7", name: "DBMS_Slides.pptx", type: "ppt", url: "/mock-files/DBMS_Slides.pptx" },
  ], [], 96, true),
  "saved-4": detail("saved-4", "System Design Primer", "Rahul Verma", ["System Design"], [
    { id: "file-8", name: "System_Design_Notes.pdf", type: "pdf", url: "/mock-files/System_Design_Notes.pdf" },
  ], [{ id: "link-2", title: "GitHub - System Design Primer", url: "https://github.com/donnemartin/system-design-primer" }], 341, true),
  "recent-1": detail("recent-1", "OS Scheduling Algorithms", "Priya Nair", ["OS", "Sem 4"], [
    { id: "file-4", name: "Scheduling_Algorithms.pptx", type: "ppt", url: "/mock-files/Scheduling_Algorithms.pptx" },
    { id: "file-5", name: "OS_Notes.pdf", type: "pdf", url: "/mock-files/OS_Notes.pdf" },
  ], [], 58),
  "recent-2": detail("recent-2", "React Hooks Deep Dive", "Aditya Kumar", ["Web Dev"], [
    { id: "file-9", name: "React_Hooks_Slides.pptx", type: "ppt", url: "/mock-files/React_Hooks_Slides.pptx" },
  ], [{ id: "link-3", title: "React Hooks reference", url: "https://react.dev/reference/react" }], 47),
  "recent-3": detail("recent-3", "Computer Networks - TCP/IP", "Meera Pillai", ["CN", "Sem 5"], [
    { id: "file-10", name: "TCP_IP_Model.pptx", type: "ppt", url: "/mock-files/TCP_IP_Model.pptx" },
    { id: "file-11", name: "CN_Unit3_Notes.pdf", type: "pdf", url: "/mock-files/CN_Unit3_Notes.pdf" },
  ], [], 73),
  "recent-4": detail("recent-4", "Excel for Data Analysis", "Vikram Singh", ["Data Analysis"], [
    { id: "file-12", name: "Excel_Data_Analysis_Workbook.xlsx", type: "xls", url: "/mock-files/Excel_Data_Analysis_Workbook.xlsx" },
  ], [], 29, true),
};