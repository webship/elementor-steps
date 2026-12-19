@templates
Feature: Saved templates
  As an editor of the site
  I want to keep parts of pages as templates and insert them into other pages
  So that I build the same parts once

  @critical
  Scenario: A saved template of the site inserted into a new page
    Given I am a logged in user with the "editor" user
    And I am editing a new page "Suite templates" in the builder
    When I open the template library in the builder
    And I open the "Templates" tab of the template library
    Then the template library should list "Call to action"
    When I insert the template "Call to action"
    Then the "Heading" widget should show "Ready to start?"
    And the "Button" widget should show "Contact us"

  Scenario: A page saved as a template, listed in the library and the administration
    Given I am a logged in user with the "admin" user
    And I am editing a new page "Suite template source" in the builder
    When I add the "Heading" widget to the page
    And I set the "Title" control to "Saved by the suite"
    And I save the page as a template named "Suite saved page"
    And I open the template library in the builder
    And I open the "Templates" tab of the template library
    Then the template library should list "Suite saved page"
    And the template library should list "Call to action"
    When I close the template library
    Then the saved templates should list "Suite saved page" as a "Page"
    And the saved templates should list "Call to action" as a "Section"
