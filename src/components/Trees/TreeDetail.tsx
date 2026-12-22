/** biome-ignore-all lint/nursery/useDestructuring: not useful for this file */
import { TableChart, Tune } from '@mui/icons-material';
import './TreeDetail.css';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  AlertTitle,
  Box,
  Button,
  Grid,
  IconButton,
  type SelectChangeEvent,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import React, { createRef, type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useApi } from '../../app/ApiContext';
import { calculateUniqueValues } from '../../app/metadataSliceUtils';
import {
  fetchProjectMetadata,
  type ProjectMetadataState,
  selectProjectMetadata,
  selectProjectStaleDataAvailable,
} from '../../app/projectMetadataSlice';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { Theme } from '../../assets/themes/theme';
import { useProjectColourData } from '../../components/ProjectSettings/useProjectColourMapping';
import LoadingState from '../../constants/loadingState';
import { SAMPLE_ID_FIELD } from '../../constants/metadataConsts';
import MetadataLoadingState from '../../constants/metadataLoadingState';
import { ResponseType } from '../../constants/responseType';
import type { TreeVersion } from '../../types/dtos';
import type {
  FieldAndColourScheme,
  PhylocanvasLegends,
  PhylocanvasMetadata,
} from '../../types/phylocanvas.interface';
import type { ResponseObject } from '../../types/responseObject.interface';
import type { Sample } from '../../types/sample.interface';
import type TreeState from '../../types/tree.interface';
import { getDefaultScheme } from '../../utilities/colourUtils';
import { isoDateLocalDate, isoDateLocalDateNoTime } from '../../utilities/dateUtils';
import {
  getProjectColourSwatches,
  getProjectFieldColours,
  hasProjectFieldColours,
} from '../../utilities/projectColourUtils';
import { getTreeData, getTreeVersions } from '../../utilities/resourceUtils';
import {
  useStateFromSearchParamsForObject,
  useStateFromSearchParamsForPrimitive,
} from '../../utilities/stateUtils';
import mapMetadataToPhylocanvas from '../../utilities/treeUtils';
import { PROJECT_COLOUR_SCHEME } from '../ProjectSettings/ColourScheme/colourSchemeMeta';
import { TreeTypes } from './PhylocanvasGL';
import type { TreeExportFunctions } from './Tree';
import Tree, { DEFAULT_INIT_TREE_HEIGHT, DEFAULT_INIT_TREE_WIDTH } from './Tree';
import ExportButton from './TreeControls/Export';
import MetadataControls from './TreeControls/Metadata';
import NodeAndLabelControls from './TreeControls/NodeAndLabel';
import ColorSchemeSelector from './TreeControls/SchemeSelector';
import Search from './TreeControls/Search';
import TreeNavigation from './TreeControls/TreeNavigation';
import TreeSamplesTable from './TreeSamplesTable';

const defaultState: TreeState = {
  blocks: [],
  nodeColumn: '',
  alignLabels: true,
  showBlockHeaders: true,
  blockHeaderFontSize: 13,
  blockPadding: 3,
  blockSize: 16,
  showLeafLabels: true,
  fontSize: 16,
  nodeSize: 6,
  fillColour: 'rgba(0,0,0,1)',
  type: TreeTypes.Rectangular,
  showInternalLabels: false,
  showBranchLengths: false,
  labelBlocks: [SAMPLE_ID_FIELD],
  keyValueLabelBlocks: false,
  showShapes: true,
  showShapeBorders: false,
  shapeBorderWidth: 1,
  shapeBorderAlpha: 1,
};

interface Style {
  label: string;
  fillColour?: string;
}

// This regex finds all node names in a newick tree
// Note that:
//  - it is less conservative than our Seq_ID regex, only checking newick constraints
//  - the presence of ) in the first []+ means that internal node names will also be captured,
//    if there are any
const treenameRegex = /[(,]+([^;:[\s,()]+)/g;

function TreeDetail() {
  const { projectAbbrev, treeId, treeVersionId } = useParams();
  const [tree, setTree] = useState<TreeVersion | null>();
  const treeRef = createRef<TreeExportFunctions>();
  const legRef = createRef<HTMLDivElement>();
  const [treeSampleNames, setTreeSampleNames] = useState<string[]>([]);
  const [tableMetadata, setTableMetadata] = useState<Sample[]>([]);
  const [phylocanvasMetadata, setPhylocanvasMetadata] = useState<PhylocanvasMetadata>({});
  const [phylocanvasLegends, setPhylocanvasLegends] = useState<PhylocanvasLegends>({});
  const [versions, setVersions] = useState<TreeVersion[]>([]);
  const [isTreeLoading, setIsTreeLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [styles, setStyles] = useState<Record<string, Style>>({});
  const [schemeOverrides, setSchemeOverrides] = useState<FieldAndColourScheme>({});
  const [state, setState] = useStateFromSearchParamsForObject(defaultState);
  const rootIdDefault: string = '0';
  const [rootId, setRootId] = useStateFromSearchParamsForPrimitive('rootId', rootIdDefault);
  const projectMetadata: ProjectMetadataState | null = useAppSelector((st) =>
    selectProjectMetadata(st, projectAbbrev),
  );

  const staleDataAvailable = useAppSelector((state) =>
    selectProjectStaleDataAvailable(state, projectAbbrev),
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const { token, tokenLoading } = useApi();
  const dispatch = useAppDispatch();
  const [controlsOpen, setControlsOpen] = useState(true);
  const [tableOpen, setTableOpen] = useState(false);
  const tableRef = useRef<HTMLDivElement | null>(null);
  const treeContainerRef = useRef<HTMLDivElement | null>(null);
  const treeSize = {
    width: DEFAULT_INIT_TREE_WIDTH,
    height: DEFAULT_INIT_TREE_HEIGHT,
  }; // Initial size that is updated on container resize
  const [expanded, setExpanded] = useState<string | false>('treeNav');

  const { scheme, viewFields, ready: coloursReady } = useProjectColourData(projectAbbrev);

  const latestVersionId = useMemo(() => {
    if (versions.length === 0) return null;
    return versions.reduce((max, v) => (v.treeVersionId > max.treeVersionId ? v : max))
      .treeVersionId;
  }, [versions]);

  // Request redux data if not loaded
  useEffect(() => {
    if (
      projectAbbrev &&
      tokenLoading !== LoadingState.LOADING &&
      tokenLoading !== LoadingState.IDLE
    ) {
      dispatch(fetchProjectMetadata({ projectAbbrev, token }));
    }
  }, [projectAbbrev, dispatch, token, tokenLoading]);

  useEffect(() => {
    // Get list of Seq_IDs from newick
    if (tree) {
      const matches = Array.from(tree.newickTree.matchAll(treenameRegex), (m) => m[1]);
      // natural sort with collator
      const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
      matches.sort(collator.compare);
      if (matches) {
        setTreeSampleNames(matches ?? []);
      }
    }
  }, [tree]);

  useEffect(() => {
    // Filter metadata by tree samples
    if (projectMetadata?.metadata && treeSampleNames.length > 0) {
      const treeSamplesSet = new Set(treeSampleNames);
      const filteredMetadata = projectMetadata.metadata.filter((row) =>
        treeSamplesSet.has(row.Seq_ID),
      );
      setTableMetadata(filteredMetadata);
    }
  }, [projectMetadata?.metadata, treeSampleNames]);

  // Compute the colour scheme mapping for each field
  const colourSchemeMapping = useMemo<FieldAndColourScheme>(() => {
    const result: FieldAndColourScheme = {};
    if (!coloursReady) return result;
    for (const field of projectMetadata?.fields ?? []) {
      if (!field.canVisualise) continue;

      const hasColours = hasProjectFieldColours(
        getProjectFieldColours(scheme, viewFields, field.columnName),
      );
      const override = schemeOverrides[field.columnName];

      result[field.columnName] =
        !override || (override === PROJECT_COLOUR_SCHEME && !hasColours)
          ? getDefaultScheme(hasColours)
          : override;
    }
    return result;
  }, [projectMetadata?.fields, scheme, viewFields, schemeOverrides, coloursReady]);

  // Map group tabular metadata to format for phylocanvas, including colour mappings
  useEffect(() => {
    if (!coloursReady || !tree || !tableMetadata.length || !projectMetadata?.fields) {
      return;
    }

    const tableUniqueValues = calculateUniqueValues(
      projectMetadata.fields.map((f) => f.columnName),
      projectMetadata.fields,
      tableMetadata,
    );

    const mappingData = mapMetadataToPhylocanvas(
      tableMetadata,
      projectMetadata.fields,
      tableUniqueValues,
      colourSchemeMapping,
      scheme,
      viewFields,
    );

    setPhylocanvasMetadata(mappingData.result);
    setPhylocanvasLegends(mappingData.legends);
  }, [
    coloursReady,
    tree,
    projectMetadata?.fields,
    colourSchemeMapping,
    tableMetadata,
    scheme,
    viewFields,
  ]);

  // Get tree historical versions
  useEffect(() => {
    const fetchVersions = async () => {
      const versionsResponse = await getTreeVersions(Number(treeId), token);
      if (versionsResponse.status === ResponseType.Success) {
        setVersions(versionsResponse.data!);
      }
    };

    if (tokenLoading !== LoadingState.LOADING && tokenLoading !== LoadingState.IDLE) {
      void fetchVersions();
    }
  }, [treeId, token, tokenLoading]);

  // Set tree properties from metadata and selected fields
  // biome-ignore lint/correctness/useExhaustiveDependencies: historic
  useEffect(() => {
    if (phylocanvasMetadata) {
      const newStyles: Record<string, Style> = {};
      const delimiter = '|';

      // Determine which leaf nodes are currently visible under the current rootId
      // Prefer using the Phylocanvas API exposed via the ref; fallback to all keys if unavailable
      const visibleLeafIDs: string[] =
        treeRef.current?.getVisibleLeafIDs?.() || Object.keys(phylocanvasMetadata);

      const visibleSet = new Set(visibleLeafIDs);

      // find the length of the longest label for each block, based only on visible leaves
      const blockLengths: Record<string, number> = {};
      blockLengths.id = 0;
      for (const [nodeId, value] of Object.entries(phylocanvasMetadata)) {
        if (!visibleSet.has(nodeId)) continue;
        const nodeIdLength = nodeId.length;
        if (nodeIdLength > blockLengths.id) {
          blockLengths.id = nodeIdLength;
        }
        for (const [block, blockValue] of Object.entries(value)) {
          let length = 0;
          if (blockValue.label) {
            if (typeof blockValue.label === 'string') {
              length = blockValue.label.length;
            } else if (blockValue.label instanceof Date) {
              length = isoDateLocalDateNoTime(blockValue.label.toISOString()).length;
            }
          }
          // check if the block has been seen before
          if (!(block in blockLengths)) {
            blockLengths[block] = length;
          } else if (length > blockLengths[block]) {
            blockLengths[block] = length;
          }
        }
      }

      // build styles only for visible leaves
      for (const [nodeId, value] of Object.entries(phylocanvasMetadata)) {
        if (!visibleSet.has(nodeId)) continue;
        const label = state.labelBlocks.map((block) => {
          let prefix = '';
          const blockLength = blockLengths[block];
          if (state.keyValueLabelBlocks) {
            prefix = `${block}=`;
          }
          if (!value[block]?.label) {
            return prefix + ' '.repeat(blockLength);
          }
          if (state.alignLabels) {
            // Assume label is already a string
            const labelString = value[block].label.toString();

            return prefix + labelString.padEnd(blockLength, ' ');
          }
          return prefix + value[block].label;
        });
        const formattedBlocksString = `${label.join(delimiter)}`;
        // If no labels were selected AND showLeafLabels is true, show the nodeId as the label
        if (formattedBlocksString.length === 0) {
          if (state.showLeafLabels) {
            newStyles[nodeId] = { label: nodeId };
          } else {
            newStyles[nodeId] = { label: '' };
          }
        } else {
          // formattedBlocksString has length > 0, don't force showing nodeId
          newStyles[nodeId] = { label: `${formattedBlocksString}` };
        }
        if (state.nodeColumn !== '') {
          newStyles[nodeId].fillColour = value[state.nodeColumn].colour;
        }
      }
      setStyles(newStyles);
    }
    // Don't include treeRef in deps:
  }, [
    state.labelBlocks,
    state.keyValueLabelBlocks,
    phylocanvasMetadata,
    state.alignLabels,
    state.showLeafLabels,
    rootId,
    state.nodeColumn,
  ]);

  const handleRefresh = () => {
    if (!projectAbbrev || !token) return;
    dispatch(fetchProjectMetadata({ projectAbbrev, token }));
  };

  const handleAccordionChange =
    (panel: string) => (_event: React.SyntheticEvent, isExpanded: boolean) => {
      setExpanded(isExpanded ? panel : false);
    };

  useEffect(() => {
    // Get tree details, including tree type
    const getTree = async () => {
      let treeResponse: ResponseObject;
      if (treeVersionId === 'latest') {
        // latestVersionId is null until fetchVersions returns data, effect will re-run once it resolves
        if (latestVersionId === null) return;
        treeResponse = await getTreeData(latestVersionId, token);
      } else {
        treeResponse = await getTreeData(Number(treeVersionId), token);
      }
      if (treeResponse.status === ResponseType.Success) {
        setTree(treeResponse.data);
        if (treeVersionId === 'latest') {
          const currentPath = window.location.href;
          const newPath = currentPath.replace('latest', treeResponse.data.treeVersionId);
          window.history.pushState(null, '', newPath);
        }
      } else {
        setErrorMsg(treeResponse.message);
      }
      setIsTreeLoading(false);
    };
    if (tokenLoading !== LoadingState.LOADING && tokenLoading !== LoadingState.IDLE) {
      void getTree();
    }
  }, [treeVersionId, token, tokenLoading, latestVersionId]);

  const renderTree = () => {
    if (isTreeLoading) {
      return <Typography>Loading tree</Typography>;
    }
    if (errorMsg && errorMsg.length > 0) {
      return (
        <Alert severity="error">
          <AlertTitle>Error</AlertTitle>
          {errorMsg}
        </Alert>
      );
    }

    if (tree) {
      return (
        <Tree
          ref={treeRef}
          source={tree.newickTree}
          resizeRef={treeContainerRef} // observe container for resizing
          size={treeSize}
          showLabels
          interactive
          metadata={phylocanvasMetadata}
          selectedIds={selectedIds}
          onSelectedIdsChange={setSelectedIds}
          rootId={rootId}
          styles={styles}
          {...state}
        />
      );
    }
    return <></>;
  };

  const renderTable = () => {
    if (tree) {
      return (
        <TreeSamplesTable
          selectedIds={selectedIds}
          setSelectedIds={setSelectedIds}
          displayFields={projectMetadata?.fields || []}
          uniqueValues={projectMetadata?.fieldUniqueValues ?? null}
          tableMetadata={tableMetadata}
          metadataLoadingState={projectMetadata?.loadingState || MetadataLoadingState.IDLE}
          emptyColumns={projectMetadata?.emptyColumns || []}
          treeName={tree.treeName}
        />
      );
    }
    return <></>;
  };

  const handleSearch = (_event: SyntheticEvent<Element, Event>, value: string[]) => {
    setSelectedIds(value);
  };

  const handleStateChange = (
    event: React.ChangeEvent<HTMLInputElement> | SelectChangeEvent<string[]>,
  ) => {
    // Detect if the event is coming from a checkbox
    const isCheckbox = (event.target as HTMLInputElement).checked !== undefined;
    setState({
      ...state,
      [event.target.name]: isCheckbox
        ? (event.target as HTMLInputElement).checked
        : event.target.value,
    });
  };

  // Scroll to metadata table when it is opened
  useEffect(() => {
    if (!tableOpen) return;

    const timeout = setTimeout(() => {
      tableRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 0);

    return () => clearTimeout(timeout);
  }, [tableOpen]);

  const renderControls = () => {
    const availableFields = projectMetadata?.fields || [];
    const allColumns = availableFields.map((field) => field.columnName);
    const visualisableColumns = availableFields
      .filter((field) => field.canVisualise)
      .map((field) => field.columnName);
    const ids = treeSampleNames ?? [];

    const handleJumpToSubtree = (id: string) => {
      if (!tree) return;
      setRootId(id);
    };

    if (tree) {
      return (
        <Grid item xs={3} sx={{ minWidth: '250px', maxWidth: '300px', margin: 0.5 }}>
          <Grid item sx={{ marginBottom: 1, marginTop: 1 }}>
            <Search options={ids} selectedIds={selectedIds} onChange={handleSearch} />
          </Grid>
          <div className="tree-controls-divider">
            <Accordion
              expanded={expanded === 'treeNav'}
              onChange={handleAccordionChange('treeNav')}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography>Tree & Navigation</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <TreeNavigation
                  state={state}
                  rootId={rootId}
                  currentVersion={tree.version}
                  versions={versions}
                  selectedIds={selectedIds}
                  onChange={handleStateChange}
                  onJumpToSubtree={handleJumpToSubtree}
                  phylocanvasRef={treeRef}
                />
              </AccordionDetails>
            </Accordion>
            <Accordion
              expanded={expanded === 'nodesLabels'}
              onChange={handleAccordionChange('nodesLabels')}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography>Nodes & Labels</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <NodeAndLabelControls
                  columns={allColumns}
                  visualColumns={visualisableColumns}
                  state={state}
                  onChange={handleStateChange}
                />
              </AccordionDetails>
            </Accordion>
            <Accordion
              expanded={expanded === 'metadataBlocks'}
              onChange={handleAccordionChange('metadataBlocks')}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography>Metadata blocks</Typography>
              </AccordionSummary>
              <AccordionDetails>
                <MetadataControls
                  columns={visualisableColumns}
                  state={state}
                  onChange={handleStateChange}
                />
              </AccordionDetails>
            </Accordion>
          </div>
        </Grid>
      );
    }
    return <></>;
  };

  const renderLegend = () => {
    const hasProjectColours = (field: string) =>
      hasProjectFieldColours(getProjectFieldColours(scheme, viewFields, field));
    function generateLegend(selectedColumn: string) {
      const legendValues = phylocanvasLegends[selectedColumn];
      if (!legendValues) {
        return null; // Handle the case where the selected column doesn't exist
      }

      return (
        <>
          <Typography variant="body2" fontWeight="bold">
            {selectedColumn}
          </Typography>
          <Grid container spacing={1} sx={{ marginBottom: '8px' }}>
            {Object.entries(legendValues).map(([label, color]) => (
              <Grid item key={label}>
                <Box display="flex" alignItems="center">
                  <Box
                    width="10px"
                    height="10px"
                    bgcolor={color}
                    marginRight="10px"
                    border={1}
                    borderColor={Theme.PrimaryGrey300}
                  />
                  <Typography variant="caption">{label || 'null'}</Typography>
                </Box>
              </Grid>
            ))}
          </Grid>
        </>
      );
    }
    if (tree && (state.nodeColumn !== '' || state.blocks.length !== 0)) {
      return (
        <Stack
          direction="column"
          spacing={6}
          alignContent="space-between"
          justifyContent="space-between"
        >
          <Box sx={{ marginTop: '20px', paddingLeft: 2 }} ref={legRef} width="100%">
            {/* Only render node colour entry if not already in the legend  */}
            {state.nodeColumn !== '' && !state.blocks.includes(state.nodeColumn) && (
              <Stack
                direction="row"
                spacing={2}
                display="flex"
                alignContent="space-between"
                justifyContent="space-between"
              >
                <div>{generateLegend(state.nodeColumn)}</div>
                <ColorSchemeSelector
                  selectedScheme={colourSchemeMapping[state.nodeColumn]}
                  onColourChange={(newColor) =>
                    setSchemeOverrides((old) => ({
                      ...old,
                      [state.nodeColumn]: newColor,
                    }))
                  }
                  variant="standard"
                  size="medium"
                  showProjectColoursOption={hasProjectColours(state.nodeColumn)}
                  projectColours={getProjectColourSwatches(
                    getProjectFieldColours(scheme, viewFields, state.nodeColumn),
                  )}
                />
              </Stack>
            )}
            {state.blocks.map(
              (block) =>
                block !== '' && (
                  <Stack
                    direction="row"
                    spacing={2}
                    alignContent="space-between"
                    justifyContent="space-between"
                    key={block}
                  >
                    <div>{generateLegend(block)}</div>
                    <ColorSchemeSelector
                      selectedScheme={colourSchemeMapping[block]}
                      onColourChange={(newColor) =>
                        setSchemeOverrides((old) => ({
                          ...old,
                          [block]: newColor,
                        }))
                      }
                      variant="standard"
                      size="medium"
                      showProjectColoursOption={hasProjectColours(block)}
                      projectColours={getProjectColourSwatches(
                        getProjectFieldColours(scheme, viewFields, block),
                      )}
                    />
                  </Stack>
                ),
            )}
          </Box>
        </Stack>
      );
    }
    return null;
  };

  const renderWarning = () => {
    if (projectMetadata?.loadingState === MetadataLoadingState.ERROR) {
      return (
        <Alert severity="error">
          <AlertTitle>Error</AlertTitle>
          An error occurred loading metadata; metadata may be missing or incomplete.
        </Alert>
      );
    }
    return <></>;
  };

  return (
    <Box>
      {renderWarning()}
      {staleDataAvailable && (
        <Alert
          severity="info"
          action={
            <Button color="inherit" size="small" onClick={handleRefresh}>
              Refresh
            </Button>
          }
          sx={{ mb: 1 }}
        >
          Newer data is available for this project.
        </Alert>
      )}
      <Box
        sx={{
          position: 'relative',
          height: 'calc(100vh - 80px)',
          display: 'flex',
        }}
      >
        <Box
          sx={{
            flex: 1,
            position: 'relative',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              flexShrink: 0,
            }}
          >
            <Typography className="pageTitle">
              {tree
                ? `${tree.treeName} - ${isoDateLocalDate(tree.versionName.replaceAll('-', '/'))}`
                : ''}
              {tree && rootId !== '0' ? ` - Subtree ${rootId}` : ''}
            </Typography>

            <Box sx={{ display: 'flex', gap: 1 }}>
              <Tooltip title={controlsOpen ? 'Hide controls' : 'Show controls'} arrow>
                <IconButton
                  onClick={() => setControlsOpen(!controlsOpen)}
                  color={controlsOpen ? 'primary' : 'default'}
                >
                  <Tune />
                </IconButton>
              </Tooltip>

              <Tooltip title={tableOpen ? 'Hide metadata table' : 'Show metadata table'} arrow>
                <IconButton
                  onClick={() => setTableOpen(!tableOpen)}
                  color={tableOpen ? 'primary' : 'default'}
                >
                  <TableChart />
                </IconButton>
              </Tooltip>

              {tree && (
                <ExportButton
                  treeName={tree.treeName}
                  phylocanvasRef={treeRef}
                  legendRef={legRef}
                  watermarkTree={projectMetadata?.watermarkTrees || false}
                />
              )}
            </Box>
          </Box>
          <Box
            ref={treeContainerRef}
            sx={{
              flex: 1,
              position: 'relative',
              minHeight: 0,
              overflow: 'hidden',
              padding: 1,
              border: 1,
              borderColor: Theme.PrimaryGrey200,
              borderRadius: 1,
            }}
          >
            {renderTree()}
          </Box>
        </Box>
        <Box
          sx={{
            width: controlsOpen ? 300 : 0,
            flexShrink: 0,
            transition: 'width 0.3s ease',
            overflow: 'hidden',
            paddingLeft: controlsOpen ? 0.5 : 0,
          }}
        >
          <Box
            sx={{
              width: 300,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <Box
              sx={{
                flex: 1,
                overflowY: 'auto',
                minHeight: 0,
                px: 1,
              }}
            >
              {renderControls()}
            </Box>
          </Box>
        </Box>
      </Box>
      <Box sx={{ paddingTop: 1 }}>{renderLegend()}</Box>
      {tableOpen && (
        <Box>
          <Box ref={tableRef}>{renderTable()}</Box>
        </Box>
      )}
    </Box>
  );
}
export default TreeDetail;
