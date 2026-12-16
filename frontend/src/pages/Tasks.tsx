import { useEffect, useMemo, useState } from "react";
import { Button, Card, Dropdown, Input, Table, Typography, message, Tag, Empty } from "antd";
import type { MenuProps } from "antd";
import { DownOutlined, CaretUpOutlined, CaretDownOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { Task } from "../types";
import { useAuthStore } from "../store/auth";

export function TasksPage() {
  const { user } = useAuthStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"alphabetical" | "difficulty" | "reward">("alphabetical");
  const [showOnlyMine, setShowOnlyMine] = useState(false);
  const [rewardSortOrder, setRewardSortOrder] = useState<"ascend" | "descend" | null>(null);

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const { data } = await api.get<Task[]>("/tasks");
      setTasks(data.filter((task) => task.status !== "closed"));
    } catch {
      message.error("Не удалось загрузить задачи");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const visibleTasks = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("ru");
    const difficultyOrder: Record<string, number> = { easy: 0, medium: 1, hard: 2 };

    const ownershipFilteredTasks = showOnlyMine
      ? tasks.filter((task) => task.author_id === user?.id || task.assigned_to_id === user?.id)
      : tasks;

    const filteredTasks = normalizedSearch
      ? ownershipFilteredTasks.filter((task) => {
          const searchableText = [task.title, task.description, task.required_skills]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase("ru");
          return searchableText.includes(normalizedSearch);
        })
      : ownershipFilteredTasks;

    return [...filteredTasks].sort((firstTask, secondTask) => {
      if (rewardSortOrder) {
        const diff = (firstTask.reward ?? 0) - (secondTask.reward ?? 0);
        return rewardSortOrder === "ascend" ? diff : -diff;
      }

      if (sortBy === "difficulty") {
        return (difficultyOrder[firstTask.difficulty || ""] ?? 3) - (difficultyOrder[secondTask.difficulty || ""] ?? 3);
      }

      if (sortBy === "reward") {
        return (firstTask.reward ?? 0) - (secondTask.reward ?? 0);
      }

      return firstTask.title.localeCompare(secondTask.title, "ru", { sensitivity: "base" });
    });
  }, [search, sortBy, tasks, showOnlyMine, user?.id, rewardSortOrder]);

  const sortOptions: MenuProps["items"] = [
    { key: "alphabetical", label: "По алфавитному порядку" },
    { key: "difficulty", label: "По сложности" },
    { key: "reward", label: "По награде" }
  ];

  const sortLabels = {
    alphabetical: "По алфавитному порядку",
    difficulty: "По сложности",
    reward: "По награде"
  };

  return (
    <div className="space-y-6">
      <div className="page-toolbar">
        <Typography.Title level={2} className="page-title">Задачи</Typography.Title>
        {user?.role === "company" && user.verification_status === "verified" && (
          <Button type="primary">
            <Link to="/tasks/new">Создать задачу</Link>
          </Button>
        )}
      </div>
      <Card
        title="Список задач"
        extra={
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span className="sort-label">Сортировка:</span>
            <Button
              type="text"
              size="small"
              icon={<CaretUpOutlined />}
              style={{ color: rewardSortOrder === "ascend" ? "#1677ff" : undefined }}
              onClick={() => setRewardSortOrder(rewardSortOrder === "ascend" ? null : "ascend")}
              title="По возрастанию"
            />
            <Button
              type="text"
              size="small"
              icon={<CaretDownOutlined />}
              style={{ color: rewardSortOrder === "descend" ? "#1677ff" : undefined }}
              onClick={() => setRewardSortOrder(rewardSortOrder === "descend" ? null : "descend")}
              title="По убыванию"
            />
          </div>
        }
      >
        <div className="page-filters mb-4">
          <Dropdown
            menu={{
              items: sortOptions,
              selectedKeys: [sortBy],
              onClick: ({ key }) => setSortBy(key as typeof sortBy)
            }}
            trigger={["click"]}
          >
            <Button>
              Фильтр: {sortLabels[sortBy]} <DownOutlined />
            </Button>
          </Dropdown>
          <Input
            placeholder="Поиск по задачам и навыкам"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {user && (
            <Button
              type={showOnlyMine ? "primary" : "default"}
              onClick={() => setShowOnlyMine((value) => !value)}
            >
              Мои задачи
            </Button>
          )}
        </div>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={visibleTasks}
          locale={{
            emptyText: (
              <div className="empty-panel">
                <Empty description="Пока нет задач" />
              </div>
            )
          }}
          columns={[
            { title: "ID", dataIndex: "display_id", width: 80 },
            {
              title: "Заголовок",
              dataIndex: "title",
              render: (_: string, record: Task) => <Link to={`/tasks/${record.id}`}>{record.title}</Link>
            },
            {
              title: "Статус",
              dataIndex: "status",
              render: (value: string) => (
                <Tag
                  className="status-tag"
                  color={value === "open" ? "green" : value === "in_progress" ? "blue" : value === "awaiting_review" ? "gold" : "default"}
                >
                  {value.replace(/_/g, " ")}
                </Tag>
              )
            },
            {
              title: "Режим",
              dataIndex: "execution_mode",
              render: (value?: string) => <Tag>{value || "classic"}</Tag>
            },
            {
              title: "Награда",
              dataIndex: "reward",
              render: (value?: number | null) => (value ? `${value} ₽` : "-")
            },
            {
              title: "Отклики",
              dataIndex: "responses_count",
              width: 100,
              render: (value?: number) => value ?? 0
            }
          ]}
          pagination={{ pageSize: 10 }}
        />
      </Card>
    </div>
  );
}