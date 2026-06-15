import os

from groq import Groq
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
client = Groq(api_key=GROQ_API_KEY)

while True:
    q = input("You: ")

    if q == "exit":
        break

    chat = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {"role": "user", "content": q}
        ]
    )

    print(chat.choices[0].message.content)