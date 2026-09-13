import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

export type StoredFile =
{
	fileName: string;
	fileType: string;
	fileSize: bigint;
	storageKey: string; // The web path used in static serving
};

export async function saveFileLocally(file: File): Promise<StoredFile>
{
	const bytes = await file.arrayBuffer();
	const buffer = Buffer.from(bytes);

	const uploadDir = path.join(process.cwd(), "public", "uploads");
	await mkdir(uploadDir, { recursive: true });

	const safeFileName = `${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
	const filePath = path.join(uploadDir, safeFileName);

	await writeFile(filePath, buffer);

	return {
    	fileName: file.name,
    	fileType: file.type || "application/octet-stream",
    	fileSize: BigInt(file.size),
    	storageKey: `/uploads/${safeFileName}`,
 	};
}