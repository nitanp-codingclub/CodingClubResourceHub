import { NextResponse } from "next/server";

export async function POST(request: Request)
{
	try
	{
		const formData = await request.formData();

		const title = formData.get("title") as string;
		const tags = formData.getAll("tags") as string[];
		const links = formData.getAll("links") as string[];
		const files = formData.getAll("files") as File[];

		if (!title || title.trim() === "")
		{
			return NextResponse.json(
				{ 
					error: "Title is required." 
				},
				{ 
					status: 400 
				}
			);
		}

		if (files.length === 0 && links.length === 0)
		{
			return NextResponse.json(
				{ 
					error: "At least one file or link is required."
				},
				{ 
					status: 400 
				}
	  		);
		}

		const processedFiles = [];
		for (const file of files) {
			processedFiles.push({
				name: file.name,
				size: file.size,
				type: file.type,
			});
		}

		console.log("Resource Created:", { title, tags, links, processedFiles });

		return NextResponse.json({ success: true }, { status: 201 });
	} 
	catch (error)
	{
		console.error("Error creating resource:", error);
		return NextResponse.json(
			{ 
				error: "Internal Server Error"
			},
			{
				status: 500
			}
		);
  	}
}