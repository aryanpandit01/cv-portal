export interface SidebarMenuItem {
  label: string;
  icon?: string;
  route?: string;
  children?: SidebarMenuItem[];
  expanded?: boolean;
}

export const SIDEBAR_MENU: SidebarMenuItem[] = [
  // {
  //   label: 'Model Versioning Rollback',
  //   icon: 'pi pi-search',
  //   route: '/model-versioning-rollback',
  // },
  // {
  //   label: 'Operator Feedback Loop',
  //   icon: 'pi pi-search',
  //   route: '/operator-feedback-loop',
  // },
  // {
  //   label: 'Store Image Heatmap',
  //   icon: 'pi pi-search',
  //   route: '/store-image-heatmap',
  // },
  // {
  //   label: 'Drift Detection & Shadow Mode',
  //   icon: 'pi pi-chart-line',
  //   route: '/drift-detection-and-shadow-mode'
  // },
  // {
  //   label: 'Jam Pileup Detection',
  //   icon: 'pi pi-search',
  //   route: '/jam-pileup-detection'
  // },

  // {
  //   label: 'Model Versioning',
  //   icon: 'pi pi-sliders-h',
  //   route: '/model-versioning'
  // },

  {
    label: 'Hector',
    icon: 'pi pi-eye',
    expanded: true,
    children: [
      {
        label: 'Dashboard',
        icon: 'pi pi-users',
        route: '/hector-dashboard',
      },
      // {
      //   label: 'Controls',
      //   icon: 'pi pi-chart-line',e
      //   route: '/hector-dashboard',
      //   expanded: true,
      //   children: [
      //     {
      //       label: 'Manager',
      //       icon: 'pi pi-users',
      //       route: '/hector-dashboard/manager',
      //     },
      //     {
      //       label: 'Operator',
      //       icon: 'pi pi-users',
      //       route: '/hector-dashboard/operator',
      //     },
      //   ],
      // },
      {
        label: 'Camera Diagnosis',
        icon: 'pi pi-video',
        route: '/camera-diagnostics',
      },
    ],
  },
];
