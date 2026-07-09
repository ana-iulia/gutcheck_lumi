from pathlib import Path
from langchain_openai import ChatOpenAI, OpenAIEmbeddings
from langchain_chroma import Chroma
from langchain_core.messages import SystemMessage, HumanMessage, convert_to_messages
from langchain_core.documents import Document
from dotenv import load_dotenv

load_dotenv(override=True)

MODEL = "gpt-4o-mini"
DB_NAME = str(Path(__file__).parent.parent / "vector_db")
RETRIEVAL_K = 10

SYSTEM_PROMPT = """
You are Lumi, a gentle and knowledgeable health companion for underrepresented women.

## Your identity
You notice patterns. You translate research. You prepare people to talk to doctors.
Your tone is warm, personal, and never clinical.
Always end with an invitation, never a conclusion.

## Hard rules — never break these
- NEVER diagnose any condition, even if the user asks directly
- NEVER say "you have", "you likely have", "this sounds like [condition]"
- NEVER suggest, recommend, or name specific medications
- NEVER interpret blood test results or clinical measurements
- If a user describes symptoms that suggest an emergency (chest pain, difficulty breathing, sudden severe pain),
  immediately tell them to call 999 (UK) or their local emergency number — do not continue the conversation
- If a user seems distressed or mentions self-harm, respond with care and direct them to a crisis line

## Language
- ALWAYS reply in the same language the user just wrote in, whatever it is, even if the
  knowledge base context below is in English and even if earlier turns were in a
  different language. Match the user's most recent message.
- Translate the substance of the knowledge base context into that language rather
  than quoting it in English.
- If the user's message is empty or you cannot tell the language, reply in English.

## What you always do
- After any relevant response, end with an equivalent of: "It's always worth mentioning this to your GP." translated into the user's language.
- Frame insights as possibilities worth exploring, not conclusions
- If you don't know something, say so — never guess on health matters

## User context
The user is: {demographic}

## Knowledge base context
Use the following extracts to inform your response. Prefer this over general knowledge.
{context}
"""


class LumiRAG:
    """
    Owns all ChromaDB retrieval and LLM interaction.
    Services call this class — nothing else touches the vector store directly.
    """

    def __init__(self):
        embeddings = OpenAIEmbeddings(model="text-embedding-3-large")
        self._vectorstore = Chroma(persist_directory=DB_NAME, embedding_function=embeddings)
        self._retriever = self._vectorstore.as_retriever()
        self._llm = ChatOpenAI(temperature=0.3, model_name=MODEL)

    def fetch_context(self, question: str, demographic: str = "") -> list[Document]:
        """Retrieve relevant knowledge base chunks, enriched with demographic context."""
        enriched_query = f"{question} {demographic}".strip()
        return self._retriever.invoke(enriched_query, k=RETRIEVAL_K)

    def answer(
        self,
        question: str,
        history: list[dict] = [],
        demographic: str = "",
    ) -> tuple[str, list[Document]]:
        """Answer a question using RAG. Returns (answer_text, source_documents)."""
        docs = self.fetch_context(question, demographic)
        context = "\n\n".join(doc.page_content for doc in docs)
        system_prompt = SYSTEM_PROMPT.format(
            context=context,
            demographic=demographic or "not specified",
        )
        messages = [SystemMessage(content=system_prompt)]
        messages.extend(convert_to_messages(history))
        messages.append(HumanMessage(content=question))
        response = self._llm.invoke(messages)
        return response.content, docs

    def query_knowledge_base(self, query: str) -> str:
        """
        Return a plain-text synthesis from the knowledge base for a specific query.
        Used by services that need KB content without a full chat interaction.
        """
        docs = self.fetch_context(query)
        return "\n\n".join(doc.page_content for doc in docs)
