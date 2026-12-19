@site-settings
Feature: The site settings of the builder
  As the administrator of the site
  I want to see the global colours and the settings the builder applies to every page
  So that the pages share one design

  Scenario: The global colours of the site
    Given I am a logged in user with the "admin" user
    When I open the page "Builder Playground" in the builder
    And I open the site settings in the builder
    Then the panel should show "Site Settings"
    When I open the "Global Colors" site settings in the builder
    Then the global colors should include "Primary" with the value "#6EC1E4"
    And the global colors should include "Accent"
    And the global colors should not include "Brand"
