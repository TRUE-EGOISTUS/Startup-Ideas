import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom"; // добавлен Link
import { Alert, Button, Card, Descriptions, Form, Input, InputNumber, List, Modal, Tag, Typography, message, Tabs, Empty } from "antd";
import { DeleteOutlined, ExclamationCircleOutlined } from "@ant-design/icons";
import { api, getUserPublic } from "../lib/api";
import { Task, TaskExecution, TaskResponse, PublicUser } from "../types";
import { useAuthStore } from "../store/auth";

function parseUtcDeadline(value: string): number | null {
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function TaskDetailPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [solutions, setSolutions] = useState<TaskExecution[]>([]);
  const [task, setTask] = useState<Task | null>(null);
  const [assignedExecutor, setAssignedExecutor] = useState<PublicUser | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const isCompanyAuthor = user?.role === "company" && task?.author_id === user.id;
  const isSpecialist = user?.role === "specialist";
  const isOpenMode = task?.execution_mode === "open";
  const deadlineAt = task?.deadline ? parseUtcDeadline(task.deadline) : null;
  const openSubmissionDeadlinePassed = !!task?.deadline && (deadlineAt === null || deadlineAt <= now);
  const isClassicMode = !task?.execution_mode || task?.execution_mode === "classic";
  const canChat = !!task && !!user &&
    (task.execution_mode === "open" || !!task.assigned_to_id) &&
    (user.id === task.author_id || user.id === task.assigned_to_id);
  const responses = task?.responses ?? [];
  const activeResponses = responses.filter((response) => response.status === "pending" || response.status === "queued");
  const executions = task?.executions ?? [];
  const canRespondClassic = isSpecialist && isClassicMode &&
    (task?.status === "open" || task?.status === "ready_for_next");
  const canSubmitClassicSolution = isSpecialist && isClassicMode &&
    task?.assigned_to_id === user?.id && task?.status === "in_progress";
  const canSubmitOpenSolution = isSpecialist && isOpenMode &&
    task?.status === "open" && !openSubmissionDeadlinePassed;
  const canReviewClassicSolution = isCompanyAuthor && isClassicMode && task?.status === "awaiting_review";
  const hasAssignedExecutor = !!task?.assigned_to_id;

  const loadTask = async () => {
    if (!taskId) return;
    try {
      const { data } = await api.get<Task>(`/tasks/${taskId}`);
      setTask(data);
    } catch {
      message.error("Не удалось загрузить задачу");
    }
  };

  const loadSolutions = async () => {
    if (!taskId) return;
    try {
      const { data } = await api.get<TaskExecution[]>(`/tasks/${taskId}/solutions`);
      setSolutions(data);
    } catch {
      message.error("Не удалось загрузить решения");
    }
  };

  useEffect(() => {
    loadTask();
  }, [taskId]);

  useEffect(() => {
    if (deadlineAt === null) return;
    const timeout = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, deadlineAt - Date.now())
    );
    return () => window.clearTimeout(timeout);
  }, [deadlineAt]);

  useEffect(() => {
    if (!task?.assigned_to_id) {
      setAssignedExecutor(null);
      return;
    }
    getUserPublic(task.assigned_to_id)
      .then(({ data }) => setAssignedExecutor(data))
      .catch(() => setAssignedExecutor(null));
  }, [task?.assigned_to_id]);

  useEffect(() => {
    if (isCompanyAuthor && isOpenMode) {
      loadSolutions();
    }
  }, [isCompanyAuthor, isOpenMode, taskId]);

  const onRespond = async (values: { message: string }) => {
    if (!taskId) return;
    try {
      await api.post(`/tasks/${taskId}/responses`, values);
      message.success("Отклик отправлен");
      loadTask();
    } catch {
      message.error("Не удалось отправить отклик");
    }
  };

  const onAcceptResponse = async (responseId: number) => {
    if (!taskId) return;
    try {
      await api.put(`/tasks/${taskId}/responses/${responseId}/accept`);
      message.success("Исполнитель назначен");
      loadTask();
    } catch {
      message.error("Не удалось принять отклик");
    }
  };

  const onRejectResponse = async (responseId: number) => {
    if (!taskId) return;
    try {
      await api.put(`/tasks/${taskId}/responses/${responseId}/reject`);
      message.success("Отклик отклонён");
      loadTask();
    } catch {
      message.error("Не удалось отклонить отклик");
    }
  };

  const onComplete = async (values: { solution_url?: string; comment?: string }) => {
    if (!taskId) return;
    try {
      await api.post(`/tasks/${taskId}/complete`, values);
      message.success("Задача отправлена на ревью");
      loadTask();
    } catch {
      message.error("Не удалось завершить задачу");
    }
  };

  const onReview = async (values: { rating: number; feedback?: string }) => {
    if (!taskId) return;
    try {
      await api.post(`/tasks/${taskId}/review`, values);
      message.success("Ревью отправлено");
      setIsReviewModalOpen(false);
      loadTask();
    } catch {
      message.error("Не удалось отправить ревью");
    }
  };

  const onSubmitOpenSolution = async (values: { solution_url?: string; comment?: string }) => {
    if (!taskId) return;
    try {
      await api.post(`/tasks/${taskId}/open-solution`, values);
      message.success("Решение отправлено");
      loadSolutions();
      loadTask();
    } catch {
      message.error("Не удалось отправить решение");
    }
  };

  const onAcceptSolution = async (values: { execution_id: number; rating: number; feedback?: string }) => {
    if (!taskId) return;
    try {
      await api.put(`/tasks/${taskId}/solutions/${values.execution_id}/accept`, null, {
        params: { rating: values.rating, feedback: values.feedback }
      });
      message.success("Решение принято");
      loadSolutions();
      loadTask();
    } catch {
      message.error("Не удалось принять решение");
    }
  };

  const onRejectSolution = async (executionId: number) => {
    if (!taskId) return;
    try {
      await api.put(`/tasks/${taskId}/solutions/${executionId}/reject`);
      message.success("Решение отклонено");
      loadSolutions();
      loadTask();
    } catch {
      message.error("Не удалось отклонить решение");
    }
  };

  const confirmRejectSolution = (executionId: number) => {
    Modal.confirm({
      title: "Отклонить решение?",
      content: "Решение будет отмечено как отклонённое, а исполнитель получит уведомление.",
      okText: "Отклонить",
      okType: "danger",
      cancelText: "Отмена",
      onOk: () => onRejectSolution(executionId)
    });
  };

  const onCloseTask = async () => {
    if (!taskId) return;
    try {
      await api.put(`/tasks/${taskId}/close`);
      message.success("Задача закрыта; история сохранена");
      navigate("/tasks");
    } catch {
      message.error("Не удалось закрыть задачу");
    }
  };

  const confirmCloseTask = () => {
    Modal.confirm({
      title: "Точно закрыть задачу?",
      icon: <ExclamationCircleOutlined style={{ color: "#ff4d4f" }} />,
      centered: true,
      content: (
        <div>
          <p style={{ marginBottom: 8 }}>Задача перестанет принимать отклики и решения. История останется доступна:</p>
          <div
            style={{
              backgroundColor: "var(--app-surface-soft)",
              color: "var(--app-ink)",
              borderRadius: 4,
              padding: "8px 12px",
            }}
          >
            <ul
              style={{
                listStyleType: "disc",
                listStylePosition: "outside",
                paddingLeft: 24,
                margin: 0,
                color: "var(--app-ink)",
              }}
            >
              <li>отклики специалистов;</li>
              <li>сданные решения и история их проверки;</li>
              <li>переписка по задаче.</li>
            </ul>
          </div>
        </div>
      ),
      okText: "Да, закрыть задачу",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: onCloseTask
    });
  };

  const tabItems = [
    {
      key: "overview",
      label: "Обзор",
      children: task ? (
        <Card title="Детали">
          <Descriptions column={1} bordered>
            <Descriptions.Item label="Название">{task.title}</Descriptions.Item>
            <Descriptions.Item label="Создатель">
              <Link to={`/profile/${task.author_id}`}>{task.author_email || "-"}</Link>
            </Descriptions.Item>
            <Descriptions.Item label="Исполнитель">
              {task.assigned_to_id ? (
                <Link to={`/profile/${task.assigned_to_id}`}>
                  {assignedExecutor?.username || `Исполнитель #${task.assigned_to_id}`}
                </Link>
              ) : "-"}
            </Descriptions.Item>
            <Descriptions.Item label="Описание">{task.description || "-"}</Descriptions.Item>
            <Descriptions.Item label="Статус">
              <Tag className="status-tag" color={task.status === "open" ? "green" : task.status === "closed" ? "red" : "blue"}>
                {task.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Откликов">{task.responses_count ?? 0}</Descriptions.Item>
            <Descriptions.Item label="Режим">{task.execution_mode || "classic"}</Descriptions.Item>
            <Descriptions.Item label="Награда">{task.reward ?? "-"}</Descriptions.Item>
            <Descriptions.Item label="Сложность">{task.difficulty || "-"}</Descriptions.Item>
          </Descriptions>
        </Card>
      ) : (
        <Empty description="Данных по задаче пока нет" />
      )
    },
    ...(canChat
      ? [{
          key: "chat",
          label: "Чат",
          children: (
            <Card>
              <Button type="primary">
                <Link to={`/tasks/${taskId}/chat`}>Открыть чат задачи</Link>
              </Button>
            </Card>
          )
        }]
      : []),
    ...(isSpecialist && isClassicMode && (canRespondClassic || canSubmitClassicSolution)
      ? [{
          key: "respond",
          label: canSubmitClassicSolution ? "Сдача решения" : "Отклик",
          children: (
            <div className="space-y-6">
              {canRespondClassic && (
                <Card title="Откликнуться">
                  <Form layout="vertical" onFinish={onRespond}>
                    <Form.Item label="Сообщение" name="message" rules={[{ required: true }]}>
                      <Input.TextArea rows={2} />
                    </Form.Item>
                    <Button type="primary" htmlType="submit">Отправить</Button>
                  </Form>
                </Card>
              )}
              {canSubmitClassicSolution && (
                <Card title="Завершить задачу (исполнитель)">
                  <Form layout="vertical" onFinish={onComplete}>
                    <Form.Item label="Ссылка на решение" name="solution_url">
                      <Input />
                    </Form.Item>
                    <Form.Item label="Комментарий" name="comment">
                      <Input.TextArea rows={2} />
                    </Form.Item>
                    <Button type="primary" htmlType="submit">Отправить</Button>
                  </Form>
                </Card>
              )}
            </div>
          )
        }]
      : []),
    ...(canSubmitOpenSolution
      ? [{
          key: "open-solution",
          label: "Решение",
          children: (
            <Card title="Open-режим: отправить решение">
              <Form layout="vertical" onFinish={onSubmitOpenSolution}>
                <Form.Item label="Ссылка на решение" name="solution_url">
                  <Input />
                </Form.Item>
                <Form.Item label="Комментарий" name="comment">
                  <Input.TextArea rows={2} />
                </Form.Item>
                <Button type="primary" htmlType="submit">Отправить</Button>
              </Form>
            </Card>
          )
        }]
      : []),
    ...(isCompanyAuthor && isClassicMode
      ? [{
          key: "responses",
          label: "Отклики",
          children: (
            <Card title="Отклики специалистов">
              <div className="page-toolbar mb-4">
                <Typography.Text>Активных откликов: {activeResponses.length}</Typography.Text>
                <Button onClick={loadTask}>Обновить отклики</Button>
              </div>
              {hasAssignedExecutor && (
                <Alert
                  className="mb-4"
                  type="warning"
                  showIcon
                  message="У задачи уже есть исполнитель"
                  description="Принять или отклонить отклики нельзя, пока текущий исполнитель не будет снят с задачи (например, завершит её, откажется или не уложится в срок)."
                />
              )}
              <List
                dataSource={activeResponses}
                locale={{ emptyText: <div className="empty-panel"><Empty description="Пока нет откликов" /></div> }}
                renderItem={(item: TaskResponse) => (
                  <List.Item
                    actions={[
                      <Button
                        key="accept"
                        type="primary"
                        disabled={hasAssignedExecutor}
                        title={hasAssignedExecutor ? "У задачи уже есть исполнитель" : undefined}
                        onClick={() => onAcceptResponse(item.id)}
                      >
                        Назначить
                      </Button>,
                      <Button
                        key="reject"
                        danger
                        disabled={hasAssignedExecutor}
                        title={hasAssignedExecutor ? "У задачи уже есть исполнитель" : undefined}
                        onClick={() => onRejectResponse(item.id)}
                      >
                        Отклонить
                      </Button>
                    ]}
                  >
                    <List.Item.Meta
                      title={<Link to={`/profile/${item.user_id}`}>{item.user_nickname || `User ${item.user_id}`}</Link>}
                      description={item.message || "Сообщение не указано"}
                    />
                  </List.Item>
                )}
              />
            </Card>
          )
        }]
      : []),
    ...(isCompanyAuthor && isClassicMode && (executions.length > 0 || canReviewClassicSolution)
      ? [{
          key: "execution",
          label: "Выполнение",
          children: (
            <>
              <Card
                title="Ответ исполнителя"
                extra={canReviewClassicSolution && (
                  <Button type="primary" onClick={() => setIsReviewModalOpen(true)}>
                    Оставить ревью
                  </Button>
                )}
              >
                <List
                  dataSource={executions}
                  locale={{ emptyText: <div className="empty-panel"><Empty description="Исполнитель ещё не сдал решение" /></div> }}
                  renderItem={(execution) => (
                    <List.Item>
                      <div>
                        <div><strong>Исполнитель:</strong> <Link to={`/profile/${execution.user_id}`}>{execution.user_nickname || `User ${execution.user_id}`}</Link></div>
                        <div>
                          Ссылка на решение:{" "}
                          {execution.solution_url ? (
                            <a
                              href={/^https?:\/\//i.test(execution.solution_url) ? execution.solution_url : `https://${execution.solution_url}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {execution.solution_url}
                            </a>
                          ) : "-"}
                        </div>
                        <div>Комментарий: {execution.comment || "-"}</div>
                        <Tag className="status-tag">{execution.status}</Tag>
                        {(execution.rating || execution.feedback) && (
                          <div className="mt-2">
                            <div>Оценка ревью: {execution.rating ?? "-"}</div>
                            <div>Комментарий ревью: {execution.feedback || "-"}</div>
                          </div>
                        )}
                      </div>
                    </List.Item>
                  )}
                />
              </Card>
              <Modal
                title="Ревью решения"
                open={isReviewModalOpen}
                onCancel={() => setIsReviewModalOpen(false)}
                footer={null}
                destroyOnClose
              >
                <Form layout="vertical" onFinish={onReview}>
                  <Form.Item label="Оценка" name="rating" rules={[{ required: true }]}>
                    <InputNumber min={1} max={5} className="w-full" />
                  </Form.Item>
                  <Form.Item label="Комментарий" name="feedback">
                    <Input.TextArea rows={2} />
                  </Form.Item>
                  <Button type="primary" htmlType="submit">Отправить</Button>
                </Form>
              </Modal>
            </>
          )
        }]
      : []),
    ...(isCompanyAuthor && isOpenMode
      ? [{
          key: "solutions",
          label: "Решения",
          children: (
            <Card title="Решения (автор)">
              <div className="page-toolbar">
                <Typography.Text>Решений: {solutions.length}</Typography.Text>
                <Button onClick={loadSolutions}>Обновить</Button>
              </div>
              <List
                dataSource={solutions}
                locale={{ emptyText: <div className="empty-panel"><Empty description="Решений пока нет" /></div> }}
                renderItem={(item) => (
                  <List.Item>
                    <div>
                      <div>ID: {item.id} | Исполнитель: <Link to={`/profile/${item.user_id}`}>{item.user_nickname || `User ${item.user_id}`}</Link> | Status: {item.status}</div>
                      <div>URL: {item.solution_url || "-"}</div>
                      <div>Comment: {item.comment || "-"}</div>
                      {(item.rating || item.feedback) && (
                        <div>Ревью: {item.rating ?? "-"} | {item.feedback || "-"}</div>
                      )}
                    </div>
                    {item.status === "pending" && (
                      <Button danger onClick={() => confirmRejectSolution(item.id)}>
                        Отклонить
                      </Button>
                    )}
                  </List.Item>
                )}
              />
              <Form layout="inline" onFinish={onAcceptSolution}>
                <Form.Item label="ID решения" name="execution_id" rules={[{ required: true }]}>
                  <InputNumber min={1} />
                </Form.Item>
                <Form.Item label="Оценка" name="rating" rules={[{ required: true }]}>
                  <InputNumber min={1} max={5} />
                </Form.Item>
                <Form.Item label="Комментарий" name="feedback">
                  <Input />
                </Form.Item>
                <Button type="primary" htmlType="submit">Принять</Button>
              </Form>
            </Card>
          )
        }]
      : []),
    ...(isCompanyAuthor
      ? [{
          key: "danger",
          label: "Закрыть",
          children: (
            <Card title="Закрыть задачу">
              <Alert
                className="mb-4"
                type="warning"
                showIcon
                message="Осторожно, необратимое действие"
                description="Задача будет закрыта. Её отклики, решения и история выполнения сохранятся."
              />
              <Button danger icon={<DeleteOutlined />} onClick={confirmCloseTask}>
                Закрыть задачу
              </Button>
            </Card>
          )
        }]
      : [])
  ];

  return (
    <div className="space-y-6">
      <Typography.Title level={2} className="page-title">
          {task?.title || "Задача"}
        </Typography.Title>
      <Tabs items={tabItems} />
    </div>
  );
}