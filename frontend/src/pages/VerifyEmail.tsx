import { Alert, Button, Card, Spin, Typography } from "antd";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../lib/api";

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [state, setState] = useState<"ready" | "loading" | "success" | "error">("ready");
  const [emailUpdated, setEmailUpdated] = useState(false);
  const requestStartedRef = useRef(false);
  const token = searchParams.get("token");

  const verifyEmail = async () => {
    if (!token || requestStartedRef.current) return;
    requestStartedRef.current = true;
    setState("loading");
    try {
      const { data } = await api.post<{ message: string }>("/auth/verify-email", null, { params: { token } });
      setEmailUpdated(data.message === "Email updated successfully");
      setState("success");
    } catch {
      requestStartedRef.current = false;
      setState("error");
    }
  };

  return (
    <div className="auth-page">
      <Card className="auth-card" title="Подтверждение почты">
        {state === "ready" && token && (
          <>
            <Typography.Paragraph>Нажмите кнопку, чтобы подтвердить адрес электронной почты.</Typography.Paragraph>
            <Button type="primary" onClick={() => void verifyEmail()}>Подтвердить почту</Button>
          </>
        )}
        {state === "ready" && !token && (
          <Alert
            type="error"
            message="Ссылка для подтверждения не содержит токен"
            description="Проверьте ссылку из письма или запросите новую."
          />
        )}
        {state === "loading" && <Spin />}
        {state === "success" && (
          <Alert
            type="success"
            message={emailUpdated ? "Адрес электронной почты изменён" : "Почта подтверждена"}
            description={
              <Link to={emailUpdated ? "/" : "/login"}>
                {emailUpdated ? "Вернуться на сайт" : "Перейти ко входу"}
              </Link>
            }
          />
        )}
        {state === "error" && (
          <>
            <Alert
              type="error"
              message="Не удалось подтвердить почту"
              description="Ссылка могла устареть или запрос не выполнился. Проверьте подключение и попробуйте ещё раз."
            />
            {token && <Button className="mt-4" onClick={() => void verifyEmail()}>Повторить</Button>}
          </>
        )}
      </Card>
    </div>
  );
}
