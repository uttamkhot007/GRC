import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Database,
  GitBranch,
  Plus,
  Search,
  ArrowRight,
  Server,
  Cloud,
  FileText,
  Shield,
  Eye,
  Network,
  Trash2,
  Edit,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { DataLineageNode, DataLineageEdge } from "@shared/schema";

const nodeTypes = [
  { value: "database", label: "Database", icon: Database },
  { value: "application", label: "Application", icon: Server },
  { value: "api", label: "API", icon: Network },
  { value: "file_system", label: "File System", icon: FileText },
  { value: "cloud_storage", label: "Cloud Storage", icon: Cloud },
  { value: "data_warehouse", label: "Data Warehouse", icon: Database },
  { value: "stream", label: "Stream", icon: GitBranch },
  { value: "external", label: "External", icon: Server },
];

const dataClassifications = [
  { value: "public", label: "Public", color: "bg-chart-2" },
  { value: "internal", label: "Internal", color: "bg-chart-1" },
  { value: "confidential", label: "Confidential", color: "bg-chart-3" },
  { value: "restricted", label: "Restricted", color: "bg-destructive" },
  { value: "pii", label: "PII", color: "bg-destructive" },
  { value: "phi", label: "PHI", color: "bg-destructive" },
  { value: "pci", label: "PCI", color: "bg-chart-3" },
];

const transformationTypes = [
  { value: "etl", label: "ETL" },
  { value: "api_call", label: "API Call" },
  { value: "replication", label: "Replication" },
  { value: "streaming", label: "Streaming" },
  { value: "manual", label: "Manual" },
  { value: "batch", label: "Batch" },
  { value: "real_time", label: "Real Time" },
];

const nodeFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  nodeType: z.string().min(1, "Node type is required"),
  dataClassification: z.string().optional(),
  owner: z.string().optional(),
  location: z.string().optional(),
  metadata: z.string().optional(),
  tags: z.string().optional(),
  isActive: z.boolean().default(true),
});

type NodeFormValues = z.infer<typeof nodeFormSchema>;

const edgeFormSchema = z.object({
  sourceId: z.string().min(1, "Source node is required"),
  targetId: z.string().min(1, "Target node is required"),
  transformationType: z.string().optional(),
  dataElements: z.string().optional(),
  frequency: z.string().optional(),
  isActive: z.boolean().default(true),
});

type EdgeFormValues = z.infer<typeof edgeFormSchema>;

function getNodeIcon(nodeType: string) {
  const config = nodeTypes.find((t) => t.value === nodeType);
  return config?.icon || Database;
}

function getClassificationBadge(classification: string | null | undefined) {
  if (!classification) return null;
  const config = dataClassifications.find((c) => c.value === classification);
  if (!config) return null;
  return (
    <Badge className={`${config.color} text-white border-0 text-xs`}>
      {config.label}
    </Badge>
  );
}

export default function DataLineagePage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [nodeTypeFilter, setNodeTypeFilter] = useState<string>("all");
  const [classificationFilter, setClassificationFilter] = useState<string>("all");
  const [isNodeDialogOpen, setIsNodeDialogOpen] = useState(false);
  const [isEdgeDialogOpen, setIsEdgeDialogOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<DataLineageNode | null>(null);
  const [activeTab, setActiveTab] = useState("nodes");

  const { data: nodes = [], isLoading: nodesLoading } = useQuery<DataLineageNode[]>({
    queryKey: ["/api/data-lineage-nodes", currentTenantId],
  });

  const { data: edges = [], isLoading: edgesLoading } = useQuery<DataLineageEdge[]>({
    queryKey: ["/api/data-lineage-edges", currentTenantId],
  });

  const createNodeMutation = useMutation({
    mutationFn: async (data: NodeFormValues) => {
      let parsedMetadata = null;
      if (data.metadata) {
        try {
          parsedMetadata = JSON.parse(data.metadata);
        } catch {
          parsedMetadata = null;
        }
      }
      return apiRequest("POST", "/api/data-lineage-nodes", {
        ...data,
        metadata: parsedMetadata,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-lineage-nodes"] });
      setIsNodeDialogOpen(false);
      setEditingNode(null);
      nodeForm.reset();
      toast({ title: "Node created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create node", description: error.message, variant: "destructive" });
    },
  });

  const deleteNodeMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/data-lineage-nodes/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-lineage-nodes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/data-lineage-edges"] });
      toast({ title: "Node deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete node", description: error.message, variant: "destructive" });
    },
  });

  const createEdgeMutation = useMutation({
    mutationFn: async (data: EdgeFormValues) => {
      return apiRequest("POST", "/api/data-lineage-edges", {
        ...data,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-lineage-edges"] });
      setIsEdgeDialogOpen(false);
      edgeForm.reset();
      toast({ title: "Data flow created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create data flow", description: error.message, variant: "destructive" });
    },
  });

  const deleteEdgeMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/data-lineage-edges/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-lineage-edges"] });
      toast({ title: "Data flow deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete data flow", description: error.message, variant: "destructive" });
    },
  });

  const nodeForm = useForm<NodeFormValues>({
    resolver: zodResolver(nodeFormSchema),
    defaultValues: {
      name: "",
      description: "",
      nodeType: "",
      dataClassification: "",
      owner: "",
      location: "",
      metadata: "",
      tags: "",
      isActive: true,
    },
  });

  const edgeForm = useForm<EdgeFormValues>({
    resolver: zodResolver(edgeFormSchema),
    defaultValues: {
      sourceId: "",
      targetId: "",
      transformationType: "",
      dataElements: "",
      frequency: "",
      isActive: true,
    },
  });

  const filteredNodes = useMemo(() => {
    return nodes.filter((node) => {
      const matchesSearch =
        !searchQuery ||
        node.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        node.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        node.owner?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = nodeTypeFilter === "all" || node.nodeType === nodeTypeFilter;
      const matchesClassification =
        classificationFilter === "all" || node.dataClassification === classificationFilter;
      return matchesSearch && matchesType && matchesClassification;
    });
  }, [nodes, searchQuery, nodeTypeFilter, classificationFilter]);

  const stats = useMemo(() => {
    const sourceSystems = new Set(
      nodes.filter((n) => ["database", "file_system", "external", "cloud_storage"].includes(n.nodeType)).map((n) => n.id)
    );
    const sensitiveClassifications = ["confidential", "restricted", "pii", "phi", "pci"];
    const sensitiveNodeIds = new Set(
      nodes.filter((n) => sensitiveClassifications.includes(n.dataClassification || "")).map((n) => n.id)
    );
    const sensitivePaths = edges.filter(
      (e) => sensitiveNodeIds.has(e.sourceId || "") || sensitiveNodeIds.has(e.targetId || "")
    ).length;

    return {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      sourceSystems: sourceSystems.size,
      sensitivePaths,
    };
  }, [nodes, edges]);

  const getNodeName = (id: string | null | undefined) => {
    if (!id) return "Unknown";
    const node = nodes.find((n) => n.id === id);
    return node?.name || "Unknown";
  };

  const openEditNodeDialog = (node: DataLineageNode) => {
    setEditingNode(node);
    nodeForm.reset({
      name: node.name,
      description: node.description || "",
      nodeType: node.nodeType,
      dataClassification: node.dataClassification || "",
      owner: node.owner || "",
      location: node.location || "",
      metadata: node.metadata ? JSON.stringify(node.metadata, null, 2) : "",
      tags: node.tags || "",
      isActive: node.isActive ?? true,
    });
    setIsNodeDialogOpen(true);
  };

  const openCreateNodeDialog = () => {
    setEditingNode(null);
    nodeForm.reset({
      name: "",
      description: "",
      nodeType: "",
      dataClassification: "",
      owner: "",
      location: "",
      metadata: "",
      tags: "",
      isActive: true,
    });
    setIsNodeDialogOpen(true);
  };

  const isLoading = nodesLoading || edgesLoading;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="data-lineage-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">Data Lineage Tracking</h1>
          <p className="text-muted-foreground">
            Track data flows, transformations, and lineage across your organization
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button onClick={openCreateNodeDialog} data-testid="button-create-node">
            <Plus className="h-4 w-4 mr-2" /> Add Node
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsEdgeDialogOpen(true)}
            data-testid="button-create-edge"
          >
            <GitBranch className="h-4 w-4 mr-2" /> Add Flow
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-nodes">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10">
                <Database className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-total-nodes">{stats.totalNodes}</p>
                <p className="text-xs text-muted-foreground">Total Data Nodes</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-total-edges">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-1/10">
                <GitBranch className="h-5 w-5 text-chart-1" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-total-edges">{stats.totalEdges}</p>
                <p className="text-xs text-muted-foreground">Total Data Flows</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-source-systems">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-2/10">
                <Server className="h-5 w-5 text-chart-2" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-source-systems">{stats.sourceSystems}</p>
                <p className="text-xs text-muted-foreground">Source Systems</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-sensitive-paths">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <Shield className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-sensitive-paths">{stats.sensitivePaths}</p>
                <p className="text-xs text-muted-foreground">Sensitive Data Paths</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search nodes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={nodeTypeFilter} onValueChange={setNodeTypeFilter}>
          <SelectTrigger className="w-48" data-testid="select-node-type-filter">
            <SelectValue placeholder="All Node Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Node Types</SelectItem>
            {nodeTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={classificationFilter} onValueChange={setClassificationFilter}>
          <SelectTrigger className="w-48" data-testid="select-classification-filter">
            <SelectValue placeholder="All Classifications" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Classifications</SelectItem>
            {dataClassifications.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList data-testid="tabs-lineage">
          <TabsTrigger value="nodes" data-testid="tab-nodes">
            <Database className="h-4 w-4 mr-2" /> Nodes ({filteredNodes.length})
          </TabsTrigger>
          <TabsTrigger value="flows" data-testid="tab-flows">
            <GitBranch className="h-4 w-4 mr-2" /> Data Flows ({edges.length})
          </TabsTrigger>
          <TabsTrigger value="diagram" data-testid="tab-diagram">
            <Eye className="h-4 w-4 mr-2" /> Flow Diagram
          </TabsTrigger>
        </TabsList>

        <TabsContent value="nodes">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
              <CardTitle>Data Nodes</CardTitle>
            </CardHeader>
            <CardContent>
              {filteredNodes.length === 0 ? (
                <div className="text-center py-12" data-testid="empty-nodes">
                  <Database className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Data Nodes</h3>
                  <p className="text-muted-foreground mb-4">
                    {searchQuery || nodeTypeFilter !== "all" || classificationFilter !== "all"
                      ? "No nodes match your filters"
                      : "Add your first data node to start tracking lineage"}
                  </p>
                  <Button onClick={openCreateNodeDialog} data-testid="button-create-first-node">
                    <Plus className="h-4 w-4 mr-2" /> Add Node
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table data-testid="table-nodes">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Classification</TableHead>
                        <TableHead>Owner</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredNodes.map((node) => {
                        const NodeIcon = getNodeIcon(node.nodeType);
                        return (
                          <TableRow key={node.id} data-testid={`row-node-${node.id}`}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <NodeIcon className="h-4 w-4 text-muted-foreground" />
                                <span className="font-medium" data-testid={`text-node-name-${node.id}`}>
                                  {node.name}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" data-testid={`badge-node-type-${node.id}`}>
                                {nodeTypes.find((t) => t.value === node.nodeType)?.label || node.nodeType}
                              </Badge>
                            </TableCell>
                            <TableCell data-testid={`badge-classification-${node.id}`}>
                              {getClassificationBadge(node.dataClassification)}
                            </TableCell>
                            <TableCell data-testid={`text-owner-${node.id}`}>
                              {node.owner || "-"}
                            </TableCell>
                            <TableCell data-testid={`text-location-${node.id}`}>
                              {node.location || "-"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={node.isActive ? "default" : "secondary"}
                                data-testid={`badge-status-${node.id}`}
                              >
                                {node.isActive ? "Active" : "Inactive"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditNodeDialog(node)}
                                  data-testid={`button-edit-node-${node.id}`}
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => deleteNodeMutation.mutate(node.id)}
                                  data-testid={`button-delete-node-${node.id}`}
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
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="flows">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
              <CardTitle>Data Flows</CardTitle>
              <Button
                variant="outline"
                onClick={() => setIsEdgeDialogOpen(true)}
                data-testid="button-add-flow"
              >
                <Plus className="h-4 w-4 mr-2" /> Add Flow
              </Button>
            </CardHeader>
            <CardContent>
              {edges.length === 0 ? (
                <div className="text-center py-12" data-testid="empty-edges">
                  <GitBranch className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Data Flows</h3>
                  <p className="text-muted-foreground mb-4">
                    Create data flows to connect your nodes
                  </p>
                  <Button onClick={() => setIsEdgeDialogOpen(true)} data-testid="button-create-first-edge">
                    <Plus className="h-4 w-4 mr-2" /> Add Flow
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table data-testid="table-edges">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Source</TableHead>
                        <TableHead></TableHead>
                        <TableHead>Target</TableHead>
                        <TableHead>Transformation</TableHead>
                        <TableHead>Data Elements</TableHead>
                        <TableHead>Frequency</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {edges.map((edge) => (
                        <TableRow key={edge.id} data-testid={`row-edge-${edge.id}`}>
                          <TableCell>
                            <span className="font-medium" data-testid={`text-edge-source-${edge.id}`}>
                              {getNodeName(edge.sourceId)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          </TableCell>
                          <TableCell>
                            <span className="font-medium" data-testid={`text-edge-target-${edge.id}`}>
                              {getNodeName(edge.targetId)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" data-testid={`badge-transform-${edge.id}`}>
                              {transformationTypes.find((t) => t.value === edge.transformationType)?.label ||
                                edge.transformationType ||
                                "-"}
                            </Badge>
                          </TableCell>
                          <TableCell data-testid={`text-data-elements-${edge.id}`}>
                            <span className="text-sm text-muted-foreground max-w-[200px] truncate block">
                              {edge.dataElements || "-"}
                            </span>
                          </TableCell>
                          <TableCell data-testid={`text-frequency-${edge.id}`}>
                            {edge.frequency || "-"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={edge.isActive ? "default" : "secondary"}
                              data-testid={`badge-edge-status-${edge.id}`}
                            >
                              {edge.isActive ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteEdgeMutation.mutate(edge.id)}
                              data-testid={`button-delete-edge-${edge.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="diagram">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
              <CardTitle>Visual Flow Diagram</CardTitle>
            </CardHeader>
            <CardContent>
              {nodes.length === 0 ? (
                <div className="text-center py-12" data-testid="empty-diagram">
                  <Network className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Data to Visualize</h3>
                  <p className="text-muted-foreground">Add nodes and flows to see the diagram</p>
                </div>
              ) : (
                <FlowDiagram nodes={nodes} edges={edges} />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isNodeDialogOpen} onOpenChange={(open) => { setIsNodeDialogOpen(open); if (!open) setEditingNode(null); }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="text-node-dialog-title">
              {editingNode ? "Edit Data Node" : "Create Data Node"}
            </DialogTitle>
            <DialogDescription>
              {editingNode ? "Update the data node details" : "Add a new data node to the lineage graph"}
            </DialogDescription>
          </DialogHeader>
          <Form {...nodeForm}>
            <form
              onSubmit={nodeForm.handleSubmit((data) => createNodeMutation.mutate(data))}
              className="space-y-4"
            >
              <FormField
                control={nodeForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Customer Database" {...field} data-testid="input-node-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={nodeForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Describe this data node..." {...field} data-testid="input-node-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={nodeForm.control}
                  name="nodeType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Node Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-node-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {nodeTypes.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={nodeForm.control}
                  name="dataClassification"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Classification</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-node-classification">
                            <SelectValue placeholder="Select classification" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {dataClassifications.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={nodeForm.control}
                  name="owner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Data Team" {...field} data-testid="input-node-owner" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={nodeForm.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., AWS us-east-1" {...field} data-testid="input-node-location" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={nodeForm.control}
                name="metadata"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Metadata (JSON)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='{"key": "value"}'
                        className="font-mono text-sm"
                        {...field}
                        data-testid="input-node-metadata"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={nodeForm.control}
                name="tags"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tags</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., production, critical" {...field} data-testid="input-node-tags" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={nodeForm.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <FormLabel className="text-sm font-medium">Active</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="switch-node-active"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createNodeMutation.isPending} data-testid="button-submit-node">
                  {createNodeMutation.isPending ? "Saving..." : editingNode ? "Update Node" : "Create Node"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isEdgeDialogOpen} onOpenChange={setIsEdgeDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle data-testid="text-edge-dialog-title">Create Data Flow</DialogTitle>
            <DialogDescription>Define a data flow between two nodes</DialogDescription>
          </DialogHeader>
          <Form {...edgeForm}>
            <form
              onSubmit={edgeForm.handleSubmit((data) => createEdgeMutation.mutate(data))}
              className="space-y-4"
            >
              <FormField
                control={edgeForm.control}
                name="sourceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Source Node</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edge-source">
                          <SelectValue placeholder="Select source node" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {nodes.map((node) => (
                          <SelectItem key={node.id} value={node.id}>
                            {node.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={edgeForm.control}
                name="targetId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Target Node</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edge-target">
                          <SelectValue placeholder="Select target node" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {nodes.map((node) => (
                          <SelectItem key={node.id} value={node.id}>
                            {node.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={edgeForm.control}
                name="transformationType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Transformation Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-edge-transformation">
                          <SelectValue placeholder="Select transformation" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {transformationTypes.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={edgeForm.control}
                name="dataElements"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Elements</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="e.g., customer_id, email, name"
                        {...field}
                        data-testid="input-edge-data-elements"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={edgeForm.control}
                name="frequency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Frequency</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., Daily, Hourly, Real-time" {...field} data-testid="input-edge-frequency" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={edgeForm.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <FormLabel className="text-sm font-medium">Active</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="switch-edge-active"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={createEdgeMutation.isPending} data-testid="button-submit-edge">
                  {createEdgeMutation.isPending ? "Creating..." : "Create Flow"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FlowDiagram({ nodes, edges }: { nodes: DataLineageNode[]; edges: DataLineageEdge[] }) {
  const nodeMap = useMemo(() => {
    const map = new Map<string, DataLineageNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const { layers, edgeConnections } = useMemo(() => {
    const adjacency = new Map<string, string[]>();
    const inDegree = new Map<string, number>();

    nodes.forEach((n) => {
      adjacency.set(n.id, []);
      inDegree.set(n.id, 0);
    });

    edges.forEach((e) => {
      if (e.sourceId && e.targetId) {
        const adj = adjacency.get(e.sourceId) || [];
        adj.push(e.targetId);
        adjacency.set(e.sourceId, adj);
        inDegree.set(e.targetId, (inDegree.get(e.targetId) || 0) + 1);
      }
    });

    const result: DataLineageNode[][] = [];
    const assigned = new Set<string>();

    const sources = nodes.filter((n) => (inDegree.get(n.id) || 0) === 0);
    if (sources.length > 0) {
      result.push(sources);
      sources.forEach((n) => assigned.add(n.id));
    }

    let maxIterations = 10;
    while (assigned.size < nodes.length && maxIterations > 0) {
      maxIterations--;
      const nextLayer: DataLineageNode[] = [];
      nodes.forEach((n) => {
        if (!assigned.has(n.id)) {
          const parents = edges.filter((e) => e.targetId === n.id).map((e) => e.sourceId || "");
          if (parents.length === 0 || parents.some((p) => assigned.has(p))) {
            nextLayer.push(n);
          }
        }
      });
      if (nextLayer.length === 0) {
        const remaining = nodes.filter((n) => !assigned.has(n.id));
        if (remaining.length > 0) result.push(remaining);
        break;
      }
      result.push(nextLayer);
      nextLayer.forEach((n) => assigned.add(n.id));
    }

    if (result.length === 0 && nodes.length > 0) {
      result.push(nodes);
    }

    const connections = edges
      .filter((e) => e.sourceId && e.targetId)
      .map((e) => ({
        sourceId: e.sourceId!,
        targetId: e.targetId!,
        transformationType: e.transformationType,
      }));

    return { layers: result, edgeConnections: connections };
  }, [nodes, edges]);

  const nodeLayerIndex = useMemo(() => {
    const map = new Map<string, { layer: number; index: number }>();
    layers.forEach((layer, li) => {
      layer.forEach((node, ni) => {
        map.set(node.id, { layer: li, index: ni });
      });
    });
    return map;
  }, [layers]);

  return (
    <div className="space-y-6" data-testid="flow-diagram">
      <div className="flex items-start gap-8 overflow-x-auto pb-4">
        {layers.map((layer, layerIdx) => (
          <div key={layerIdx} className="flex flex-col gap-4 min-w-[180px]" data-testid={`diagram-layer-${layerIdx}`}>
            <p className="text-xs font-medium text-muted-foreground text-center">
              {layerIdx === 0 ? "Sources" : layerIdx === layers.length - 1 && layers.length > 1 ? "Targets" : `Layer ${layerIdx + 1}`}
            </p>
            {layer.map((node) => {
              const NodeIcon = getNodeIcon(node.nodeType);
              const hasOutgoing = edgeConnections.some((e) => e.sourceId === node.id);
              return (
                <div key={node.id} className="relative" data-testid={`diagram-node-${node.id}`}>
                  <Card className="min-w-[180px]">
                    <CardContent className="p-3">
                      <div className="flex items-center gap-2 mb-1">
                        <NodeIcon className="h-4 w-4 text-primary shrink-0" />
                        <span className="text-sm font-medium truncate">{node.name}</span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline">
                          {nodeTypes.find((t) => t.value === node.nodeType)?.label || node.nodeType}
                        </Badge>
                        {getClassificationBadge(node.dataClassification)}
                      </div>
                    </CardContent>
                  </Card>
                  {hasOutgoing && layerIdx < layers.length - 1 && (
                    <div className="absolute top-1/2 -right-8 flex items-center" style={{ width: "32px" }}>
                      <div className="h-px bg-border flex-1" />
                      <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {edgeConnections.length > 0 && (
        <div className="border-t pt-4">
          <p className="text-xs font-medium text-muted-foreground mb-3">Flow Details</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {edgeConnections.map((conn, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2 p-2 rounded-md bg-muted/50 text-sm"
                data-testid={`diagram-edge-${idx}`}
              >
                <span className="font-medium truncate">{nodeMap.get(conn.sourceId)?.name || "?"}</span>
                <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0" />
                <span className="font-medium truncate">{nodeMap.get(conn.targetId)?.name || "?"}</span>
                {conn.transformationType && (
                  <Badge variant="outline" className="ml-auto shrink-0">
                    {transformationTypes.find((t) => t.value === conn.transformationType)?.label || conn.transformationType}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
