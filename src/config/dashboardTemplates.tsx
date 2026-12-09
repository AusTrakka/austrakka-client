import type React from 'react';
import ApgEchartsDashboard from '../components/Dashboards/Templates/ApgEchartsDashboard';
import DefaultEchartsDashboard from '../components/Dashboards/Templates/DefaultEchartsDashboard';
import DemoEchartsDashboard from '../components/Dashboards/Templates/DemoEchartsDashboard';
import OFNEchartsDashboard from '../components/Dashboards/Templates/OFNEchartsDashboard';
import PublicHealthDefaultEchartsDashboard from '../components/Dashboards/Templates/PublicHealthDefaultEchartsDashboard';
import PublicHealthDefaultEchartsDashboardV2 from '../components/Dashboards/Templates/PublicHealthDefaultEchartsDashboardV2';
import PublicHealthInternationalEchartsDashboard from '../components/Dashboards/Templates/PublicHealthInternationalEchartsDashboard';
import SEDemoEchartsDashboard from '../components/Dashboards/Templates/SEDemoEchartsDashboard';
import SnapEchartsDashboard from '../components/Dashboards/Templates/SnapEchartsDashboard';
import VicDashboard from '../components/Dashboards/Templates/VicDashboard';
import WithQCEcharts from '../components/Dashboards/Templates/WithQCEcharts';
import type ProjectDashboardTemplateProps from '../types/projectdashboardtemplate.props.interface';

const DashboardTemplates: Record<string, React.FC<ProjectDashboardTemplateProps>> = {
  'public-health-default': PublicHealthDefaultEchartsDashboard,
  'public-health-default-v2': PublicHealthDefaultEchartsDashboardV2,
  'public-health-international': PublicHealthInternationalEchartsDashboard,
  demo: DemoEchartsDashboard,
  default: DefaultEchartsDashboard,
  snap: SnapEchartsDashboard,
  apg: ApgEchartsDashboard,
  withqc: WithQCEcharts,
  'se-demo': SEDemoEchartsDashboard,
  ofn: OFNEchartsDashboard,
  vic: VicDashboard,
};
export default DashboardTemplates;
