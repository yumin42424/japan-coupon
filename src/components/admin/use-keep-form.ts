"use client";

import { startTransition, useActionState } from "react";

// 서버 액션 폼용. <form action={...}> 만 쓰면 React 가 처리 후 입력칸을 모두 비우기 때문에,
// 검증 오류가 났을 때 방금 쓴 내용이 사라진다. 제출을 직접 넘겨서 입력을 그대로 둔다.
// (저장에 성공해서 비워야 할 때는 각 폼이 직접 reset 한다)
// 누른 버튼의 name/value(예: intent=preview|commit)도 함께 보낸다.
export function useKeepForm<State>(
  action: (state: Awaited<State>, formData: FormData) => State | Promise<State>,
  initialState: Awaited<State>
) {
  const [state, dispatch, pending] = useActionState(action, initialState);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };

  // action 도 같이 걸어 두어, 스크립트가 준비되기 전에 제출돼도 서버 액션으로 처리된다.
  return { state, pending, formProps: { action: dispatch, onSubmit } };
}
