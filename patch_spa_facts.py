"""
patch_spa_facts.py — injects the two Spa/Belgian GP entity-linking facts
directly into pitwall_memory WITHOUT wiping the dataset.

Run once:  python patch_spa_facts.py
"""
import asyncio
from dotenv import load_dotenv

load_dotenv()
import cognee  # noqa: E402

DATASET = "pitwall_memory"

FACT_1 = (
    "The 2024 Belgian Grand Prix was held at Spa-Francorchamps, also known as Spa, Belgium. "
    "Rainfall occurred during the race and a safety car was deployed. "
    "Drivers ran hard tires for the majority of stints after the opening soft compound phase."
)

FACT_2 = (
    "At Spa (Belgian Grand Prix 2024), rainfall made the track wet and teams switched to "
    "hard compound tires after the initial soft tire phase."
)


async def main():
    print("Patching pitwall_memory with Spa/Belgian GP entity-linking facts...")
    combined = f"{FACT_1}\n{FACT_2}"
    await cognee.remember(combined, dataset_name=DATASET)
    print("Facts stored. Running cognify to rebuild the graph...")
    await cognee.cognify()
    print("Done! Graph updated.")


if __name__ == "__main__":
    asyncio.run(main())
