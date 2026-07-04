"""test_recall.py — quick recall test for the Spa rain query"""
import asyncio
from dotenv import load_dotenv

load_dotenv()
import cognee  # noqa: E402


async def main():
    query = "What tire did we run last time it rained at Spa"
    print(f"Query: {query}\n")
    results = await cognee.recall(query, datasets=["pitwall_memory"])
    print(f"--- Raw Response ({len(results)} result(s)) ---")
    for i, r in enumerate(results, 1):
        print(f"[{i}] {str(r)}")
    print("--- End ---")


if __name__ == "__main__":
    asyncio.run(main())
