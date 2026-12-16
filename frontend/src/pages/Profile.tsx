import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Avatar,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Space,
  Tag,
  Select,
  Typography,
  Upload,
  message,
} from "antd";
import {
  CameraOutlined,
  LockOutlined,
  MailOutlined,
  SaveOutlined,
  UserOutlined,
  StarOutlined,
  CheckCircleOutlined,
  LinkOutlined,
} from "@ant-design/icons";
import type { UploadProps } from "antd";
import { api, getUserPublic } from "../lib/api";
import { useAuthStore } from "../store/auth";
import { PublicUser } from "../types";
import type { Project } from "../types";

type ProfileData = {
  skills?: string | null;
  bio?: string | null;
  rating?: number;
  github_url?: string | null;
  portfolio?: string | null;
  company_name?: string | null;
  description?: string | null;
  contact_info?: string | null;
  avatar_url?: string | null;
  logo_url?: string | null;
  cover_url?: string | null;
};

export function ProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const { user, loadMe } = useAuthStore();
  const [profile, setProfile] = useState<ProfileData>({});
  const [publicUser, setPublicUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ownedProjects, setOwnedProjects] = useState<Project[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteProjectId, setInviteProjectId] = useState<string>();
  const [inviteRole, setInviteRole] = useState("member");
  const [inviting, setInviting] = useState(false);
  const [accountForm] = Form.useForm();
  const [profileForm] = Form.useForm();
  const apiBaseUrl = api.defaults.baseURL ?? "http://localhost:8000";

  const isOwn = !userId || (user && user.id === parseInt(userId));

  useEffect(() => {
    if (!user && !userId) return;
    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        if (isOwn) {
          const { data } = await api.get<ProfileData>("/users/me/profile");
          setProfile(data);
          profileForm.setFieldsValue(data);
          accountForm.setFieldsValue({
            email: user?.email,
            username: user?.username,
          });
        } else {
          const { data } = await getUserPublic(parseInt(userId!));
          setPublicUser(data);
          if (data.role === "specialist" && data.specialist_profile) {
            setProfile(data.specialist_profile);
          } else if (data.role === "company" && data.company_profile) {
            setProfile(data.company_profile);
          } else {
            setProfile({});
          }
        }
      } catch (err: any) {
        setError(err.message || "Не удалось загрузить профиль");
        message.error("Не удалось загрузить профиль");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [userId, user?.id, isOwn]);

  const saveAccount = async (values: { email: string; username: string }) => {
    if (!isOwn) return;
    try {
      await api.put("/users/me", values);
      await loadMe();
      const emailChangeRequested = values.email !== user?.email;
      message.success(
        emailChangeRequested
          ? "Ссылка для смены почты отправлена на новый адрес"
          : "Данные аккаунта сохранены"
      );
    } catch {
      message.error("Не удалось сохранить данные аккаунта");
    }
  };

  const saveProfile = async (values: ProfileData) => {
    if (!isOwn || !user) return;
    const path =
      user.role === "specialist"
        ? "/users/me/profile/specialist"
        : "/users/me/profile/company";
    try {
      const { data } = await api.put<ProfileData>(path, values);
      setProfile(data);
      message.success("Профиль сохранен");
    } catch {
      message.error("Не удалось сохранить профиль");
    }
  };

  const loadOwnedProjects = async () => {
    try {
      const { data } = await api.get<Project[]>("/ideas/projects/my");
      setOwnedProjects(data.filter((project) => project.created_by === user?.id));
    } catch {
      message.error("Не удалось загрузить проекты для приглашения");
    }
  };

  const openInvite = async () => {
    await loadOwnedProjects();
    setInviteOpen(true);
  };

  const sendInvitation = async () => {
    if (!userId || !inviteProjectId || !inviteRole.trim()) return;
    setInviting(true);
    try {
      await api.post(`/ideas/projects/${inviteProjectId}/invite/${userId}`, null, {
        params: { role: inviteRole.trim() }
      });
      message.success("Приглашение отправлено");
      setInviteOpen(false);
    } catch {
      message.error("Не удалось отправить приглашение");
    } finally {
      setInviting(false);
    }
  };

  const selectedInviteProject = ownedProjects.find((project) => project.id === inviteProjectId);
  const projectRolesForInvite = publicUser?.role === "company"
    ? selectedInviteProject?.roles_companies ?? (selectedInviteProject?.roles_specialists == null ? selectedInviteProject?.roles_needed : "")
    : selectedInviteProject?.roles_specialists ?? (selectedInviteProject?.roles_companies == null ? selectedInviteProject?.roles_needed : "");
  const inviteRoleOptions = Array.from(new Set([
    ...(projectRolesForInvite || "").split(",").map((role) => role.trim()).filter(Boolean),
    inviteRole
  ])).map((role) => ({ value: role, label: role }));

  const makeUploadProps = (imageType: "avatar" | "cover"): UploadProps => ({
    showUploadList: false,
    beforeUpload: async (file) => {
      if (!isOwn) return false;
      const formData = new FormData();
      formData.append("file", file);
      try {
        formData.append("image_type", imageType);
        const { data } = await api.post<{ image_url: string }>(
          "/users/me/avatar",
          formData,
          {
            headers: { "Content-Type": "multipart/form-data" },
          }
        );
        setProfile((current) =>
          imageType === "avatar"
            ? { ...current, avatar_url: data.image_url, logo_url: data.image_url }
            : { ...current, cover_url: data.image_url }
        );
        message.success(
          imageType === "avatar" ? "Аватар обновлен" : "Фон профиля обновлен"
        );
      } catch {
        message.error("Не удалось загрузить изображение");
      }
      return false;
    },
  });

  const profileImage = profile.avatar_url || profile.logo_url;
  const coverImage = profile.cover_url;
  const displayName = isOwn
    ? user?.username
    : publicUser?.username || "Пользователь";
  const displayEmail = isOwn ? user?.email : undefined;
  const skillTags = (profile.skills || "")
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
  const safeExternalUrl = (value?: string | null) => {
    if (!value) return null;
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  };

  const profileCompletion =
    isOwn && user
      ? user.role === "specialist"
        ? [
            user.username,
            profile.skills,
            profile.github_url,
            profile.portfolio,
            profileImage,
          ].filter(Boolean).length * 20
        : [
            user.username,
            profile.company_name,
            profile.description,
            profile.contact_info,
            profileImage,
          ].filter(Boolean).length * 20
      : 0;

  return (
    <div className="profile-page space-y-6">
      <div className="profile-heading">
        <div>
          <Typography.Title level={2} className="page-title">
            {isOwn ? "Мой профиль" : "Профиль пользователя"}
          </Typography.Title>
          <Typography.Text className="profile-heading-copy">
            {isOwn
              ? "Настройте профиль, чтобы вас было проще найти в проектах."
              : "Публичная информация о пользователе."}
          </Typography.Text>
        </div>
        {!isOwn && publicUser && (
          <Tag color={publicUser.role === "company" ? "gold" : "cyan"}>
            {publicUser.role === "company" ? "Компания" : "Специалист"}
          </Tag>
        )}
      </div>

      <Card className="profile-hero" loading={loading}>
        <div className="profile-cover">
          {coverImage && (
            <img src={`${apiBaseUrl}${coverImage}`} alt="Фон профиля" />
          )}
          <div className="profile-cover-shade" />
          {isOwn && (
            <Upload {...makeUploadProps("cover")} accept="image/jpeg,image/png">
              <Button className="profile-cover-button" icon={<CameraOutlined />}>
                Изменить фон
              </Button>
            </Upload>
          )}
        </div>
        <div className="profile-hero-content">
          <div className="profile-identity">
            {isOwn ? (
              <Upload {...makeUploadProps("avatar")} accept="image/jpeg,image/png">
                <div className="profile-avatar-upload" title="Изменить аватар">
                  <Avatar
                    size={112}
                    src={profileImage ? `${apiBaseUrl}${profileImage}` : undefined}
                    icon={<UserOutlined />}
                  />
                  <span>
                    <CameraOutlined />
                  </span>
                </div>
              </Upload>
            ) : (
              <div className="profile-avatar-upload" style={{ cursor: "default" }}>
                <Avatar
                  size={112}
                  src={profileImage ? `${apiBaseUrl}${profileImage}` : undefined}
                  icon={<UserOutlined />}
                />
              </div>
            )}
            <div className="profile-identity-text">
              <Typography.Title level={3} className="profile-name">
                {displayName || "Новый пользователь"}
              </Typography.Title>
              {displayEmail && (
                <Typography.Text className="profile-email">
                  <MailOutlined /> {displayEmail}
                </Typography.Text>
              )}
              <div className="profile-meta">
                <Tag>
                  {publicUser?.role === "company"
                    ? profile.company_name || "Название компании не указано"
                    : profile.skills || "Навыки пока не указаны"}
                </Tag>
                {publicUser?.role === "specialist" &&
                  profile.rating !== undefined &&
                  profile.rating !== null && (
                    <Tag icon={<StarOutlined />} color="gold">
                      Рейтинг: {profile.rating.toFixed(1)}
                    </Tag>
                  )}
                {publicUser?.role === "company" && publicUser.verification_status === "verified" && (
                  <Tag icon={<CheckCircleOutlined />} color="success">Проверенная компания</Tag>
                )}
              </div>
            </div>
          </div>
          {isOwn && (
            <div className="profile-progress-wrap">
              <div className="profile-progress">
                <Typography.Text strong>Заполненность профиля</Typography.Text>
                <Progress percent={profileCompletion} strokeColor="#00b98a" />
                <Typography.Text type="secondary">
                  Добавьте информацию, чтобы повысить доверие.
                </Typography.Text>
              </div>
            </div>
          )}
        </div>
      </Card>

      {isOwn ? (
        <>
          <Row gutter={[20, 20]}>
            <Col xs={24} lg={15}>
              <Card title="Основная информация" extra={<UserOutlined />}>
                <Form layout="vertical" form={accountForm} onFinish={saveAccount}>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="Имя пользователя"
                        name="username"
                        rules={[{ required: true }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item
                        label="Почта"
                        name="email"
                        rules={[{ required: true, type: "email" }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                    Сохранить изменения
                  </Button>
                </Form>
              </Card>
            </Col>
            <Col xs={24} lg={9}>
              <Card title="Безопасность" extra={<LockOutlined />}>
                <Typography.Text type="secondary">
                  Пароль защищает доступ к аккаунту.
                </Typography.Text>
                <Divider />
                <Button href="/profile/password">Изменить пароль</Button>
              </Card>
            </Col>
          </Row>

          <Card
            title={
              user?.role === "company"
                ? "О компании"
                : "Профессиональный профиль"
            }
          >
            <Form layout="vertical" form={profileForm} onFinish={saveProfile}>
              {user?.role === "company" ? (
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    <Form.Item label="Название компании" name="company_name">
                      <Input placeholder="Название вашей компании" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item label="Контакты" name="contact_info">
                      <Input placeholder="Телеграм, почта, сайт" />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item label="Описание" name="description">
                      <Input.TextArea
                        rows={4}
                        placeholder="Чем занимается компания"
                      />
                    </Form.Item>
                  </Col>
                </Row>
              ) : (
                <Row gutter={16}>
                  <Col span={24}>
                    <Form.Item label="О себе" name="bio">
                      <Input.TextArea
                        rows={3}
                        maxLength={500}
                        showCount
                        placeholder="Кратко расскажите о себе и проектах, которые вам интересны"
                      />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item label="Навыки" name="skills">
                      <Input placeholder="React, UI/UX, Python" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item label="GitHub" name="github_url">
                      <Input placeholder="https://github.com/username" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={12}>
                    <Form.Item label="Портфолио" name="portfolio">
                      <Input placeholder="Ссылка на портфолио" />
                    </Form.Item>
                  </Col>
                </Row>
              )}
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />}>
                Сохранить профиль
              </Button>
            </Form>
            {user?.role === "specialist" && (
              <div style={{ marginTop: 16 }}>
                <Typography.Text strong>Рейтинг: </Typography.Text>
                <Typography.Text>
                  {profile.rating?.toFixed(1) ?? "Нет"}
                </Typography.Text>
              </div>
            )}
          </Card>
        </>
      ) : (
        <>
          {loading ? (
            <Card>
              <Typography.Text>Загрузка...</Typography.Text>
            </Card>
          ) : error ? (
            <Card>
              <Typography.Text type="danger">{error}</Typography.Text>
            </Card>
          ) : publicUser ? (
            <>
            <Card title="Информация о пользователе" extra={
              user && user.id !== publicUser.id ? (
                <Button type="primary" onClick={() => void openInvite()}>Пригласить в проект</Button>
              ) : null
            }>
              <Descriptions bordered column={1}>
                <Descriptions.Item label="Имя пользователя">
                  {publicUser.username || "-"}
                </Descriptions.Item>
                <Descriptions.Item label="Роль">
                  {publicUser.role === "company" ? "Компания" : "Специалист"}
                </Descriptions.Item>
                {publicUser.role === "specialist" &&
                  publicUser.specialist_profile && (
                    <>
                      <Descriptions.Item label="Навыки">
                        {skillTags.length ? (
                          <Space wrap>
                            {skillTags.map((skill) => <Tag key={skill} color="blue">{skill}</Tag>)}
                          </Space>
                        ) : "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label="О себе">
                        {publicUser.specialist_profile.bio || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label="Рейтинг">
                        {publicUser.specialist_profile.rating?.toFixed(1) ?? "Нет"}
                      </Descriptions.Item>
                      <Descriptions.Item label="GitHub">
                        {safeExternalUrl(publicUser.specialist_profile.github_url) ? (
                          <a href={safeExternalUrl(publicUser.specialist_profile.github_url)!} target="_blank" rel="noreferrer">
                            <LinkOutlined /> Открыть GitHub
                          </a>
                        ) : "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label="Портфолио">
                        {safeExternalUrl(publicUser.specialist_profile.portfolio) ? (
                          <a href={safeExternalUrl(publicUser.specialist_profile.portfolio)!} target="_blank" rel="noreferrer">
                            <LinkOutlined /> Открыть портфолио
                          </a>
                        ) : publicUser.specialist_profile.portfolio || "-"}
                      </Descriptions.Item>
                    </>
                  )}
                {publicUser.role === "company" &&
                  publicUser.company_profile && (
                    <>
                      <Descriptions.Item label="Название компании">
                        {publicUser.company_profile.company_name || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label="Описание">
                        {publicUser.company_profile.description || "-"}
                      </Descriptions.Item>
                      <Descriptions.Item label="Контакты">
                        {publicUser.company_profile.contact_info || "-"}
                      </Descriptions.Item>
                    </>
                  )}
              </Descriptions>
            </Card>
            <Modal
              title={`Пригласить ${publicUser.username || "пользователя"} в проект`}
              open={inviteOpen}
              onCancel={() => setInviteOpen(false)}
              onOk={() => void sendInvitation()}
              okText="Отправить приглашение"
              cancelText="Отмена"
              confirmLoading={inviting}
              okButtonProps={{ disabled: !inviteProjectId || !inviteRole.trim() }}
            >
              {ownedProjects.length === 0 ? (
                <Typography.Text type="secondary">У вас нет проектов, которыми вы управляете.</Typography.Text>
              ) : (
                <Space direction="vertical" style={{ width: "100%" }}>
                  <Typography.Text strong>
                    Тип приглашаемого участника: {publicUser.role === "company" ? "Компания" : "Специалист"}
                  </Typography.Text>
                  <Select
                    className="project-invite-select"
                    placeholder="Выберите проект"
                    value={inviteProjectId}
                    onChange={(projectId) => {
                      setInviteProjectId(projectId);
                      const project = ownedProjects.find((item) => item.id === projectId);
                      const projectRoles = publicUser?.role === "company"
                        ? project?.roles_companies ?? (project?.roles_specialists == null ? project?.roles_needed : "")
                        : project?.roles_specialists ?? (project?.roles_companies == null ? project?.roles_needed : "");
                      const firstRole = projectRoles?.split(",").map((role) => role.trim()).find(Boolean);
                      setInviteRole(firstRole || "member");
                    }}
                    options={ownedProjects.map((project) => ({ value: project.id, label: `${project.name} (#${project.display_id})` }))}
                    style={{ width: "100%" }}
                  />
                  <Typography.Text>
                    Доступные роли для этого типа участника
                  </Typography.Text>
                  <Select
                    className="project-invite-select project-invite-role-select"
                    mode="tags"
                    maxCount={1}
                    value={inviteRole ? [inviteRole] : []}
                    options={inviteRoleOptions}
                    onChange={(roles) => setInviteRole(roles[0] || "")}
                    placeholder="Выберите роль или введите новую"
                    style={{ width: "100%" }}
                  />
                  <Typography.Text type="secondary">
                    Если нужной роли нет в списке, введите ее и подтвердите Enter. Она добавится только в раздел ролей {publicUser.role === "company" ? "компаний" : "специалистов"}.
                  </Typography.Text>
                </Space>
              )}
            </Modal>
            </>
          ) : (
            <Card>
              <Typography.Text>Пользователь не найден</Typography.Text>
            </Card>
          )}
        </>
      )}
    </div>
  );
}