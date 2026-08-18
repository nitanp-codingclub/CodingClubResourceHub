type ResourcePageProps = {
  params: Promise<{ id: string }>;
};

export default async function ResourcePage({ params }: ResourcePageProps) {
  const { id } = await params;

  return (
    <main style={{ padding: "2rem" }}>
      <h1>Resource Viewer</h1>
      <p>Resource ID: {id}</p>
    </main>
  );
}
