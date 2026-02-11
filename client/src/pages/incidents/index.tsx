import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertTriangle,
  Shield,
  Plus,
  Search,
  Clock,
  Users,
  DollarSign,
  Activity,
  Eye,
  Edit,
  Trash2,
  Zap,
  Bug,
  Server,
  Lock,
  ChevronRight,
  Bell,
  CheckCircle2,
  Circle,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { Incident } from "@shared/schema";

const incidentTypes = [
  { value: "security_breach", label: "Security Breach", icon: Shield },
  { value: "data_loss", label: "Data Loss", icon: Server },
  { value: "system_outage", label: "System Outage", icon: Activity },
  { value: "malware", label: "Malware", icon: Bug },
  { value: "phishing", label: "Phishing", icon: AlertTriangle },
  { value: "insider_threat", label: "Insider Threat", icon: Users },
  { value: "physical", label: "Physical", icon: Lock },
  { value: "third_party", label: "Third Party", icon: Shield },
  { value: "ransomware", label: "Ransomware", icon: Zap },
  { value: "ddos", label: "DDoS", icon: Server },
];

const severityOptions = ["critical", "high", "medium", "low"] as const;
const priorityOptions = ["critical", "high", "medium", "low"] as const;
const statusOptions = [
  "open",
  "investigating",
  "contained",
  "remediated",
  "resolved",
  "closed",
] as const;

const severityStyles: Record<string, string> = {
  critical: "bg-destructive text-white border-0",
  high: "bg-orange-600 text-white border-0",
  medium: "bg-yellow-600 text-white border-0",
  low: "bg-green-600 text-white border-0",
};

const statusStyles: Record<string, string> = {
  open: "bg-destructive/15 text-destructive",
  investigating: "bg-orange-500/15 text-orange-400",
  contained: "bg-yellow-500/15 text-yellow-400",
  remediated: "bg-blue-500/15 text-blue-400",
  resolved: "bg-green-500/15 text-green-400",
  closed: "bg-muted text-muted-foreground",
};

const incidentFormSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters"),
  description: z.string().optional(),
  incidentType: z.string().min(1, "Incident type is required"),
  severity: z.string().min(1, "Severity is required"),
  priority: z.string().min(1, "Priority is required"),
  status: z.string().min(1, "Status is required"),
  source: z.string().optional(),
  affectedUsers: z.coerce.number().min(0).default(0),
  financialImpact: z.coerce.number().min(0).default(0),
  regulatoryNotificationRequired: z.boolean().default(false),
  rootCause: z.string().optional(),
  lessonsLearned: z.string().optional(),
  assignedTo: z.string().optional(),
});

type IncidentFormValues = z.infer<typeof incidentFormSchema>;

function formatCurrency(value: number | null | undefined): string {
  if (value == null || value === 0) return "$0";
  return "$" + value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "-";
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getTypeIcon(type: string) {
  const found = incidentTypes.find((t) => t.value === type);
  return found?.icon || AlertTriangle;
}

function getTypeLabel(type: string) {
  const found = incidentTypes.find((t) => t.value === type);
  return found?.label || type;
}

function IncidentTimeline({ incident }: { incident: Incident }) {
  const timelineSteps = [
    { label: "Detected", date: incident.detectedAt, icon: Search, color: "text-blue-400" },
    { label: "Responded", date: incident.respondedAt, icon: Activity, color: "text-orange-400" },
    { label: "Resolved", date: incident.resolvedAt, icon: CheckCircle2, color: "text-green-400" },
    { label: "Closed", date: incident.closedAt, icon: XCircle, color: "text-muted-foreground" },
  ];

  return (
    <div className="space-y-1" data-testid="incident-timeline">
      {timelineSteps.map((step, index) => {
        const StepIcon = step.icon;
        const isCompleted = !!step.date;
        return (
          <div key={step.label} className="flex items-start gap-3">
            <div className="flex flex-col items-center">
              <div
                className={`p-1.5 rounded-full border-2 ${
                  isCompleted
                    ? "border-primary bg-primary/10"
                    : "border-muted bg-muted/30"
                }`}
              >
                <StepIcon
                  className={`h-3.5 w-3.5 ${isCompleted ? step.color : "text-muted-foreground/50"}`}
                />
              </div>
              {index < timelineSteps.length - 1 && (
                <div
                  className={`w-0.5 h-8 ${
                    isCompleted ? "bg-primary/40" : "bg-muted"
                  }`}
                />
              )}
            </div>
            <div className="pt-0.5">
              <p className={`text-sm font-medium ${isCompleted ? "" : "text-muted-foreground/50"}`}>
                {step.label}
              </p>
              <p className="text-xs text-muted-foreground">
                {step.date ? formatDate(step.date) : "Pending"}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SummaryDashboard({ incidents }: { incidents: Incident[] }) {
  const stats = useMemo(() => {
    const total = incidents.length;
    const openCount = incidents.filter(
      (i) => i.status === "open" || i.status === "investigating"
    ).length;
    const regulatoryCount = incidents.filter(
      (i) => i.regulatoryNotificationRequired
    ).length;

    let totalResponseMs = 0;
    let responseCount = 0;
    incidents.forEach((i) => {
      if (i.detectedAt && i.respondedAt) {
        const diff =
          new Date(i.respondedAt).getTime() - new Date(i.detectedAt).getTime();
        if (diff > 0) {
          totalResponseMs += diff;
          responseCount++;
        }
      }
    });
    const avgResponseHours =
      responseCount > 0
        ? Math.round(totalResponseMs / responseCount / 3600000)
        : 0;

    return { total, openCount, avgResponseHours, regulatoryCount };
  }, [incidents]);

  const cards = [
    {
      title: "Total Incidents",
      value: stats.total,
      icon: Shield,
      iconColor: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      title: "Open Incidents",
      value: stats.openCount,
      icon: AlertTriangle,
      iconColor: "text-destructive",
      bgColor: "bg-destructive/10",
    },
    {
      title: "Avg Response Time",
      value: `${stats.avgResponseHours}h`,
      icon: Clock,
      iconColor: "text-orange-400",
      bgColor: "bg-orange-500/10",
    },
    {
      title: "Regulatory Notifications",
      value: stats.regulatoryCount,
      icon: Bell,
      iconColor: "text-yellow-400",
      bgColor: "bg-yellow-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {cards.map((card) => {
        const CardIcon = card.icon;
        return (
          <Card key={card.title} data-testid={`card-${card.title.toLowerCase().replace(/\s+/g, "-")}`}>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-lg ${card.bgColor}`}>
                  <CardIcon className={`h-5 w-5 ${card.iconColor}`} />
                </div>
                <div>
                  <p className="text-2xl font-bold" data-testid={`value-${card.title.toLowerCase().replace(/\s+/g, "-")}`}>
                    {card.value}
                  </p>
                  <p className="text-xs text-muted-foreground">{card.title}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function IncidentDetailSheet({
  incident,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  incident: Incident | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  if (!incident) return null;
  const TypeIcon = getTypeIcon(incident.incidentType);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto" data-testid="sheet-incident-detail">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <TypeIcon className="h-5 w-5" />
            {incident.title}
          </SheetTitle>
          <SheetDescription>Incident #{incident.id?.slice(0, 8)}</SheetDescription>
        </SheetHeader>

        <div className="space-y-6 mt-6">
          <div className="flex flex-wrap gap-2">
            <Badge className={severityStyles[incident.severity || "medium"]}>
              {incident.severity}
            </Badge>
            <Badge className={statusStyles[incident.status || "open"]}>
              {incident.status}
            </Badge>
            <Badge variant="outline" className="capitalize">
              {incident.priority || "medium"} priority
            </Badge>
          </div>

          {incident.description && (
            <div>
              <h4 className="text-sm font-medium mb-1">Description</h4>
              <p className="text-sm text-muted-foreground">{incident.description}</p>
            </div>
          )}

          <Separator />

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Type</p>
              <p className="text-sm font-medium">{getTypeLabel(incident.incidentType)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Source</p>
              <p className="text-sm font-medium">{incident.source || "-"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Affected Users</p>
              <p className="text-sm font-medium" data-testid="detail-affected-users">
                {incident.affectedUsers ?? 0}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Financial Impact</p>
              <p className="text-sm font-medium" data-testid="detail-financial-impact">
                {formatCurrency(incident.financialImpact)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Regulatory Notification</p>
              <p className="text-sm font-medium">
                {incident.regulatoryNotificationRequired ? "Required" : "Not Required"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Escalation Level</p>
              <p className="text-sm font-medium">{incident.escalationLevel ?? 0}</p>
            </div>
          </div>

          <Separator />

          <div>
            <h4 className="text-sm font-medium mb-3">Incident Timeline</h4>
            <IncidentTimeline incident={incident} />
          </div>

          {incident.rootCause && (
            <>
              <Separator />
              <div>
                <h4 className="text-sm font-medium mb-1">Root Cause</h4>
                <p className="text-sm text-muted-foreground">{incident.rootCause}</p>
              </div>
            </>
          )}

          {incident.lessonsLearned && (
            <div>
              <h4 className="text-sm font-medium mb-1">Lessons Learned</h4>
              <p className="text-sm text-muted-foreground">{incident.lessonsLearned}</p>
            </div>
          )}

          <Separator />

          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={onEdit} data-testid="button-edit-incident-detail">
              <Edit className="h-4 w-4 mr-1.5" /> Edit
            </Button>
            <Button variant="destructive" className="flex-1" onClick={onDelete} data-testid="button-delete-incident-detail">
              <Trash2 className="h-4 w-4 mr-1.5" /> Delete
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function IncidentsPage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingIncident, setEditingIncident] = useState<Incident | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const { data: incidents = [], isLoading } = useQuery<Incident[]>({
    queryKey: ["/api/incidents"],
  });

  const form = useForm<IncidentFormValues>({
    resolver: zodResolver(incidentFormSchema),
    defaultValues: {
      title: "",
      description: "",
      incidentType: "",
      severity: "medium",
      priority: "medium",
      status: "open",
      source: "",
      affectedUsers: 0,
      financialImpact: 0,
      regulatoryNotificationRequired: false,
      rootCause: "",
      lessonsLearned: "",
      assignedTo: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: IncidentFormValues) => {
      return apiRequest("POST", "/api/incidents", {
        ...data,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      setIsCreateOpen(false);
      form.reset();
      toast({ title: "Incident created successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to create incident", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: IncidentFormValues) => {
      if (!editingIncident) return;
      return apiRequest("PATCH", `/api/incidents/${editingIncident.id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      setIsCreateOpen(false);
      setEditingIncident(null);
      form.reset();
      toast({ title: "Incident updated successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update incident", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/incidents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      setIsDetailOpen(false);
      setSelectedIncident(null);
      toast({ title: "Incident deleted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to delete incident", description: error.message, variant: "destructive" });
    },
  });

  const handleEdit = (incident: Incident) => {
    setEditingIncident(incident);
    form.reset({
      title: incident.title,
      description: incident.description || "",
      incidentType: incident.incidentType,
      severity: incident.severity || "medium",
      priority: incident.priority || "medium",
      status: incident.status || "open",
      source: incident.source || "",
      affectedUsers: incident.affectedUsers ?? 0,
      financialImpact: incident.financialImpact ?? 0,
      regulatoryNotificationRequired: incident.regulatoryNotificationRequired ?? false,
      rootCause: incident.rootCause || "",
      lessonsLearned: incident.lessonsLearned || "",
      assignedTo: incident.assignedTo || "",
    });
    setIsCreateOpen(true);
  };

  const handleCreate = () => {
    setEditingIncident(null);
    form.reset({
      title: "",
      description: "",
      incidentType: "",
      severity: "medium",
      priority: "medium",
      status: "open",
      source: "",
      affectedUsers: 0,
      financialImpact: 0,
      regulatoryNotificationRequired: false,
      rootCause: "",
      lessonsLearned: "",
      assignedTo: "",
    });
    setIsCreateOpen(true);
  };

  const onSubmit = (data: IncidentFormValues) => {
    if (editingIncident) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const filteredIncidents = useMemo(() => {
    return incidents.filter((i) => {
      const matchesSearch =
        !searchQuery ||
        i.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesSeverity =
        severityFilter === "all" || i.severity === severityFilter;
      const matchesStatus =
        statusFilter === "all" || i.status === statusFilter;
      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [incidents, searchQuery, severityFilter, statusFilter]);

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">
            Incident Management
          </h1>
          <p className="text-muted-foreground">
            Track, manage, and resolve security incidents across your organization
          </p>
        </div>
        <Button onClick={handleCreate} data-testid="button-create-incident">
          <Plus className="h-4 w-4 mr-2" /> New Incident
        </Button>
      </div>

      <SummaryDashboard incidents={incidents} />

      <div className="flex items-center gap-4 mb-6 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search incidents by title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search-incidents"
          />
        </div>
        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-40" data-testid="select-filter-severity">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            {severityOptions.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40" data-testid="select-filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {statusOptions.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filteredIncidents.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Shield className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
            <h3 className="text-lg font-semibold mb-2" data-testid="text-no-incidents">
              No Incidents Found
            </h3>
            <p className="text-muted-foreground mb-4">
              {searchQuery || severityFilter !== "all" || statusFilter !== "all"
                ? "No incidents match your search criteria"
                : "No incidents have been reported yet"}
            </p>
            <Button onClick={handleCreate} data-testid="button-create-first-incident">
              <Plus className="h-4 w-4 mr-2" /> Create Incident
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <Table data-testid="table-incidents">
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead className="text-right">Affected Users</TableHead>
                  <TableHead className="text-right">Financial Impact</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredIncidents.map((incident) => {
                  const TypeIcon = getTypeIcon(incident.incidentType);
                  return (
                    <TableRow
                      key={incident.id}
                      className="cursor-pointer hover-elevate"
                      onClick={() => {
                        setSelectedIncident(incident);
                        setIsDetailOpen(true);
                      }}
                      data-testid={`row-incident-${incident.id}`}
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {incident.id?.slice(0, 8)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <TypeIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                          <span className="font-medium">{incident.title}</span>
                        </div>
                      </TableCell>
                      <TableCell className="capitalize text-sm">
                        {getTypeLabel(incident.incidentType)}
                      </TableCell>
                      <TableCell>
                        <Badge className={severityStyles[incident.severity || "medium"]} data-testid={`badge-severity-${incident.id}`}>
                          {incident.severity}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={statusStyles[incident.status || "open"]} data-testid={`badge-status-${incident.id}`}>
                          {incident.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {incident.priority || "medium"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right" data-testid={`text-affected-users-${incident.id}`}>
                        {incident.affectedUsers ?? 0}
                      </TableCell>
                      <TableCell className="text-right" data-testid={`text-financial-impact-${incident.id}`}>
                        {formatCurrency(incident.financialImpact)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {incident.createdAt
                          ? new Date(incident.createdAt).toLocaleDateString()
                          : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIncident(incident);
                              setIsDetailOpen(true);
                            }}
                            data-testid={`button-view-incident-${incident.id}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(incident);
                            }}
                            data-testid={`button-edit-incident-${incident.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteMutation.mutate(incident.id);
                            }}
                            data-testid={`button-delete-incident-${incident.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      <IncidentDetailSheet
        incident={selectedIncident}
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        onEdit={() => {
          setIsDetailOpen(false);
          if (selectedIncident) handleEdit(selectedIncident);
        }}
        onDelete={() => {
          if (selectedIncident) deleteMutation.mutate(selectedIncident.id);
        }}
      />

      <Dialog open={isCreateOpen} onOpenChange={(open) => {
        setIsCreateOpen(open);
        if (!open) {
          setEditingIncident(null);
          form.reset();
        }
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-incident-form">
          <DialogHeader>
            <DialogTitle>{editingIncident ? "Edit" : "Create"} Incident</DialogTitle>
            <DialogDescription>
              {editingIncident
                ? "Update the incident details below"
                : "Report a new security incident"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="Incident title" {...field} data-testid="input-incident-title" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe the incident..." {...field} data-testid="input-incident-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="incidentType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Incident Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-incident-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {incidentTypes.map((type) => (
                            <SelectItem key={type.value} value={type.value}>
                              {type.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="severity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Severity</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-incident-severity">
                            <SelectValue placeholder="Select severity" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {severityOptions.map((s) => (
                            <SelectItem key={s} value={s} className="capitalize">
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-incident-priority">
                            <SelectValue placeholder="Select priority" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {priorityOptions.map((p) => (
                            <SelectItem key={p} value={p} className="capitalize">
                              {p}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-incident-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {statusOptions.map((s) => (
                            <SelectItem key={s} value={s} className="capitalize">
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="source"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., SIEM, User Report, Automated Scan" {...field} data-testid="input-incident-source" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="affectedUsers"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Affected Users</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} {...field} data-testid="input-incident-affected-users" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="financialImpact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Financial Impact ($)</FormLabel>
                      <FormControl>
                        <Input type="number" min={0} {...field} data-testid="input-incident-financial-impact" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="regulatoryNotificationRequired"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="checkbox-regulatory-notification"
                      />
                    </FormControl>
                    <div className="space-y-1 leading-none">
                      <FormLabel>Regulatory Notification Required</FormLabel>
                    </div>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="assignedTo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Assigned To</FormLabel>
                    <FormControl>
                      <Input placeholder="User ID or name" {...field} data-testid="input-incident-assigned-to" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="rootCause"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Root Cause</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Root cause analysis..." {...field} data-testid="input-incident-root-cause" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="lessonsLearned"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Lessons Learned</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Key takeaways and improvements..." {...field} data-testid="input-incident-lessons-learned" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateOpen(false)}
                  data-testid="button-cancel-incident"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit-incident"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : editingIncident
                      ? "Update Incident"
                      : "Create Incident"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
