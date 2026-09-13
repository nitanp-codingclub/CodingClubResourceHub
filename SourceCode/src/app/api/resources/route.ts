import { NextResponse } from "next/server";
import { saveFileLocally, StoredFile } from "@/lib/storage";
import { db } from "@/lib/db";
import { auth } from "@/auth";
import { Prisma } from "@prisma/client";

export async function POST(request: Request)
{
	try
	{
		const session = await auth();
		const uploadedBy = session?.user?.id;

		if (!uploadedBy)
		{
			return NextResponse.json(
				{
					error: "Unauthorised. Please sign in to upload resources."
				},
				{
					status: 401
				}
			);
		}

		const formData = await request.formData();

		const title = formData.get("title") as string;
		const folderId = (formData.get("folder_id") as string) || null;
		const rawTagNames = formData.getAll("tags") as string[];
		const links = formData.getAll("links") as string[];
		const files = formData.getAll("files") as File[];

    	if (!title || !uploadedBy || (files.length === 0 && links.length === 0))
		{
      		return NextResponse.json(
        		{ 
					error: "Title, uploader ID, and at least one file or link are required." 
				},
        		{
					status: 400
				}
			);
		}

		const uniqueTagNames = Array.from(
			new Set(rawTagNames.map((t) => t.trim().toLowerCase()))
		).filter(Boolean);

    	const savedFiles: StoredFile[] = [];
    	for (const file of files)
		{
      		if (file instanceof File && file.size > 0)
			{
        		const fileData = await saveFileLocally(file);
        		savedFiles.push(fileData);
      		}
    	}

    	const newResource = await db.$transaction(async (tx: Prisma.TransactionClient) => {
	    
			const tagConnections = await Promise.all(
        		uniqueTagNames.map(async (tagName) => {
        			const tag = await tx.tags.upsert({
            			where: {
							name: tagName
						},
            			update: {},
            			create: {
							name: tagName
						},
          			});
          			return tag.tag_id;
        		})
      		);

    		return await tx.resources.create({
        		data: {
        			title: title.trim(),
        			uploaded_by: uploadedBy,
        			folder_id: folderId,
		    	    resource_files: {
            			create: savedFiles.map((file) => ({
            				file_name: file.fileName,
           		 			file_type: file.fileType,
           		 			file_size: file.fileSize,
           		 			storage_key: file.storageKey,
            			})),
        			},
	        		external_links: {
    	    		    create: links.map((link) => ({
        	    			url: link.trim(),
        	    		})),
        			},
	        		resource_tags: {
    	        		create: tagConnections.map((tagId) => ({
        			    	tag_id: tagId,
            			})),
        			},
        		},
        		include: {
          			resource_files: true,
        			external_links: true,
        			resource_tags: {
            			include: {
            				tags: true,
            			},
        			},
    			},
    		});
    	});

		const serializedResource = JSON.parse(
			JSON.stringify(newResource, (_, v) => (typeof v === "bigint" ? v.toString() : v))
    	);

    	return NextResponse.json({ success: true, data: serializedResource }, { status: 201 });
	}
	catch (error)
	{
    	console.error("Resource upload error:", error);
    	return NextResponse.json(
      		{ 
				error: "Failed to process resource creation." 
			},
      		{
				status: 500
			}
    	);
  	}
}