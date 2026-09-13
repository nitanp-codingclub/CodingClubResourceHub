import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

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

	const sanitizedOriginalName = path.basename(file.name).replace(/[^a-zA-Z0-9.-]/g, "_");

	const storedFileName = `${crypto.randomUUID()}-${sanitizedOriginalName}`;
	const filePath = path.join(uploadDir, storedFileName);

	if (!filePath.startsWith(uploadDir))
	{
		throw new Error("Invalid file path detected");
	}

	await writeFile(filePath, buffer);

	return {
    	fileName: file.name,
    	fileType: file.type || "application/octet-stream",
    	fileSize: BigInt(file.size),
    	storageKey: `/uploads/${storedFileName}`,
 	};
}