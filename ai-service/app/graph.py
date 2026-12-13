from langgraph.graph import END, START, StateGraph

from app.state import AgentState
from app.schemas import ChatRequest, ChatResponse
from app.router import route_intent
from app import chips

from app.actions.explain import run as run_explain
from app.actions.practice import run as run_practice
from app.actions.check import run as run_check


ROUTES = {
    "explain": "explain_node",
    "practice": "practice_node",
    "check": "check_node",
}


async def router_node(state: AgentState) -> dict:
  # Якщо клієнт явно вибрав дію, використовуємо її
  if state.action in ROUTES:
    return {"current_action": state.action}

  # Кнопки під відповіддю: дія відома за текстом, ML-роутер не потрібен
  chip = chips.chip_action(state.user_input)
  if chip == "solution":
    if state.current_task:
      return {"current_action": "practice", "hints_used": 3}
    chip = "practice"
  if chip == "answer":
    return {"current_action": "answer_prompt"}
  if chip == "new_task":
    return {"current_action": "practice", "current_task": None, "hints_used": 0}
  if chip in ROUTES:
    return {"current_action": chip}

  # Вільний текст: явні випадки без роутера (див. chips.free_text_action)
  rule = chips.free_text_action(state.user_input, bool(state.current_task))
  if rule == "check":
    return {"current_action": "check"}
  if rule == "hint":
    return {"current_action": "practice"}
  if rule == "solution":
    return {"current_action": "practice", "hints_used": 3}
  if rule == "new_task":
    # Нова задача замість відкритої, а не підказка до старої
    return {"current_action": "practice", "current_task": None, "hints_used": 0}
  if rule == "explain":
    return {"current_action": "explain"}

  try:
    intent = await route_intent(message=state.user_input, history=state.history)
  except Exception:
    # Якщо модель недоступна, не ламаємо запит
    intent = "explain"

  return {"current_action": intent}


def _base_request(state: AgentState, **extra) -> ChatRequest:
  return ChatRequest(
      user_id=state.user_id,
      grade=state.grade,
      subject=state.subject,
      topic=state.topic,
      topic_id=state.topic_id,
      message=state.user_input,
      history=state.history or None,
      profile=state.profile,
      **extra,
  )


async def explain_node(state: AgentState) -> dict:
  response: ChatResponse = await run_explain(_base_request(state))
  return {
      "output_text": response.reply,
      "suggestions": chips.AFTER_EXPLAIN,
  }


async def practice_node(state: AgentState) -> dict:
  response: ChatResponse = await run_practice(
      _base_request(state, task=state.current_task, hints_used=state.hints_used)
  )
  return {
      "output_text": response.reply,
      "current_task": response.task,
      "hints_used": response.hints_used or 0,
      "suggestions": chips.AFTER_PRACTICE,
  }


async def check_node(state: AgentState) -> dict:
  if not state.current_task:
    return {
        "output_text": "Спочатку попроси завдання, а потім надсилай свою відповідь.",
        "current_action": "practice",
        "suggestions": [chips.TO_PRACTICE],
    }

  response: ChatResponse = await run_check(
      _base_request(
          state,
          task=state.current_task,
          hints_used=state.hints_used,
          image_base64=state.image_base64,
      )
  )
  return {
      "output_text": response.reply,
      "check_result": response.check_result,
      "suggestions": chips.AFTER_CHECK,
  }


async def answer_prompt_node(state: AgentState) -> dict:
  # «✅ Відповісти» — це запрошення ввести відповідь, а не сама відповідь: не перевіряємо
  if not state.current_task:
    return {
        "output_text": "Спочатку попроси завдання, а потім надсилай свою відповідь.",
        "current_action": "practice",
        "suggestions": [chips.TO_PRACTICE],
    }
  return {
      "output_text": "Напиши свою відповідь у полі нижче — я перевірю 👇",
      "current_action": "practice",
      "current_task": state.current_task,
      "hints_used": state.hints_used,
      "suggestions": [chips.HINT, chips.SOLUTION],
  }


def decide_next_node(state: AgentState) -> str:
  if state.current_action == "answer_prompt":
    return "answer_prompt_node"
  # support і chat поки що ведуться як explain, доки не буде окремих вузлів
  return ROUTES.get(state.current_action, "explain_node")


workflow = StateGraph(AgentState)

workflow.add_node("router_node", router_node)
workflow.add_node("explain_node", explain_node)
workflow.add_node("practice_node", practice_node)
workflow.add_node("check_node", check_node)
workflow.add_node("answer_prompt_node", answer_prompt_node)

workflow.add_edge(START, "router_node")
workflow.add_conditional_edges("router_node", decide_next_node, {
    "explain_node": "explain_node",
    "practice_node": "practice_node",
    "check_node": "check_node",
    "answer_prompt_node": "answer_prompt_node",
})
workflow.add_edge("explain_node", END)
workflow.add_edge("practice_node", END)
workflow.add_edge("check_node", END)
workflow.add_edge("answer_prompt_node", END)

app_graph = workflow.compile()