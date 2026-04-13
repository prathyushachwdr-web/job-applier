import httpx

async def fetch_lever_jobs(company_name: str):
    url = f"https://api.lever.co/v0/postings/{company_name}?mode=json"

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(url)
        response.raise_for_status()
        data = response.json()

    return data