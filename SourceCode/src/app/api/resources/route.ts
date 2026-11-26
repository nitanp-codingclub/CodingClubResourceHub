import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import {
	FileValidationError,
	saveFileLocally,
	StoredFile,
	validateUploadBatch,
} from "@/lib/storage";
import { db } from "@/lib/db";
import { auth } from "@/auth";
import { Prisma } from "@prisma/client";
import { getFriendlyFileType } from "@/lib/utils";
import { normalizeSafeExternalUrl } from "@/lib/url";
import { verifyExternalUrlsWithSafeBrowsing } from "@/lib/urlSafety";
import {
	getFormFiles,
	getFormString,
	getFormStrings,
	MAX_TITLE_LENGTH,
	normalizeValidatedTags,
} from "@/lib/validation";

export async function POST(request: Request) {
	try {
		const session = await auth();
		const uploadedBy = session?.user?.id;

		if (!uploadedBy) {
			return NextResponse.json(
				{
					error: "Unauthorised. Please sign in to upload resources.",
				},
				{
					status: 401,
				}
			);
		}

		const formData = await request.formData();
		const title = getFormString(formData, "title");
		const rawTagNames = getFormStrings(formData, "tags");
		const links = getFormStrings(formData, "links");
		const files = getFormFiles(formData, "files");

		if (!title || title.length > MAX_TITLE_LENGTH) {
			return NextResponse.json(
				{
					error: `Title is required and must be at most ${MAX_TITLE_LENGTH} characters.`,
				},
				{
					status: 400,
				}
			);
		}

		const uniqueTagNames = normalizeValidatedTags(rawTagNames);

		const normalizedLinks: string[] = [];
		for (const rawLink of links) {
			if (!rawLink.trim()) continue;
			const safeUrl = normalizeSafeExternalUrl(rawLink);
			if (!safeUrl) {
				return NextResponse.json(
					{
						error: "All external links must use a valid http:// or https:// URL.",
					},
					{ status: 400 }
				);
			}
			normalizedLinks.push(safeUrl);
		}

		if (files.length === 0 && normalizedLinks.length === 0) {
			return NextResponse.json(
				{
					error: "At least one non-empty file or valid link is required.",
				},
				{
					status: 400,
				}
			);
		}

		const safeBrowsingCheck = await verifyExternalUrlsWithSafeBrowsing(normalizedLinks);
		if (!safeBrowsingCheck.ok) {
			return NextResponse.json(
				{ error: safeBrowsingCheck.error },
				{ status: safeBrowsingCheck.status }
			);
		}

		validateUploadBatch(files);

		const savedFiles: StoredFile[] = [];

		for (const file of files) {
			if (file instanceof File && file.size > 0) {
				const fileData = await saveFileLocally(file);
				savedFiles.push(fileData);
			}
		}

		const newResource = await db.$transaction(
			async (tx: Prisma.TransactionClient) => {
				const folder = await tx.folders.create({
					data: {
						name: title.trim(),
					},
				});

				const tagConnections = await Promise.all(
					uniqueTagNames.map(async (tagName) => {
						const tag = await tx.tags.upsert({
							where: {
								name: tagName,
							},
							update: {},
							create: {
								name: tagName,
							},
						});

						return tag.tag_id;
					})
				);

				const resourceId = randomUUID();
				const [resourceTitleColumn] = await tx.$queryRaw<
					{ has_title_column: boolean }[]
				>`
					SELECT EXISTS (
						SELECT 1
						FROM information_schema.columns
						WHERE table_schema = current_schema()
						  AND table_name = 'resources'
						  AND column_name = 'title'
					) AS has_title_column
				`;

				if (resourceTitleColumn.has_title_column) {
					await tx.$executeRaw`
						INSERT INTO resources (resource_id, title, folder_id, uploaded_by)
						VALUES (${resourceId}::uuid, ${title.trim()}, ${folder.folder_id}::uuid, ${uploadedBy}::uuid)
					`;
				} else {
					await tx.$executeRaw`
						INSERT INTO resources (resource_id, folder_id, uploaded_by)
						VALUES (${resourceId}::uuid, ${folder.folder_id}::uuid, ${uploadedBy}::uuid)
					`;
				}

				if (savedFiles.length > 0) {
					await tx.resource_files.createMany({
						data: savedFiles.map((file) => ({
							resource_id: resourceId,
							file_name: file.fileName,
							file_type:
								file.fileName.split(".").pop()?.toLowerCase() ||
								file.fileType,
							file_size: file.fileSize,
							storage_key: file.storageKey,
						})),
					});
				}


				if (normalizedLinks.length > 0) {
					await tx.external_links.createMany({
						data: normalizedLinks.map((link) => ({
							resource_id: resourceId,
							url: link,
						})),
					});
				}

				if (tagConnections.length > 0) {
					await tx.resource_tags.createMany({
						data: tagConnections.map((tagId) => ({
							resource_id: resourceId,
							tag_id: tagId,
						})),
					});
				}

				return { resource_id: resourceId };
			}
		);

		const serializedResource = JSON.parse(
			JSON.stringify(newResource, (_, v) =>
				typeof v === "bigint" ? v.toString() : v
			)
		);

		return NextResponse.json(
			{
				success: true,
				data: serializedResource,
			},
			{
				status: 201,
			}
		);
	} catch (error) {
		if (error instanceof FileValidationError) {
			return NextResponse.json(
				{
					error: error.message,
				},
				{
					status: 400,
				}
			);
		}

		console.error("Resource upload error:", error);

		return NextResponse.json(
			{
				error: "Failed to process resource creation.",
			},
			{
				status: 500,
			}
		);
	}
}

export async function GET() {
	try {
		const session = await auth();
		const currentUserId = session?.user?.id;

		if (!currentUserId) {
			return NextResponse.json(
				{ error: "Unauthorized" },
				{ status: 401 }
			);
		}

		const resources = await db.resources.findMany({
			include: {
				folders: true,

				users: {
					select: {
						name: true,
						avatar_url: true,
					},
				},

				resource_files: true,
				external_links: true,

				resource_tags: {
					include: {
						tags: true,
					},
				},

				saved_resources: currentUserId
					? {
							where: {
								user_id: currentUserId,
							},
						}
					: false,
			},

			orderBy: {
				created_at: "desc",
			},
		});

		const formattedResources = resources.map((resource) => ({
			id: resource.resource_id,

			// Use folders.name for title
			title: resource.folders?.name || "Untitled resource",

			author: resource.users.name,
			authorAvatar: resource.users.avatar_url,

			tags: resource.resource_tags.map((rt) => rt.tags.name),

			fileTypes: resource.resource_files.map((file) =>
				getFriendlyFileType(
					file.file_type || "",
					file.file_name
				)
			),

			filesCount: resource.resource_files.length,
			linksCount: resource.external_links.length,

			savedByCurrentUser: Boolean(
				resource.saved_resources?.length
			),

			createdAt: resource.created_at,
		}));

		return NextResponse.json(formattedResources);
	} catch (error) {
		console.error("Failed to fetch resources:", error);

		return NextResponse.json(
			{
				error: "Failed to fetch resources.",
			},
			{
				status: 500,
			}
		);
	}
}