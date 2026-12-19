@access
Feature: Who may use the builder
  As the administrator of the site
  I want the role manager to keep some roles out of the page builder
  So that only the people I choose change the design of the pages

  Scenario: The role manager keeps contributors out
    Given I am a logged in user with the "admin" user
    When I am on the "Role manager" admin screen
    Then I should see "Manage What Your Users Can Edit"
    And the role manager should keep "Contributor" out of the builder
    And the role manager should not keep "Editor" out of the builder
    And the role manager should not keep "Author" out of the builder

  @critical
  Scenario: An editor opens the pages in the builder
    Given I am a logged in user with the "editor" user
    Then the pages list should offer the builder for "Widgets"
    And the pages list should not offer the builder for "Sample Page"
    When I open the page "Widgets" in the builder
    Then I should see the page builder editing "Widgets"

  Scenario: An author opens their own post in the builder
    Given I am a logged in user with the "author" user
    Then the posts list should offer the builder for "Author notes"
    When I open the post "Author notes" in the builder
    Then I should see the page builder editing "Author notes"

  @js-off
  Scenario: A contributor is kept out of the builder
    Given I am a logged in user with the "contributor" user
    Then the posts list should not offer the builder for "Contributor draft"
    And the builder should be refused for the post "Contributor draft"
    And I should not see the page builder

  Scenario: The screens of the builder in the administration
    Given I am a logged in user with the "admin" user
    When I am on the "Page builder settings" admin screen
    Then I should see "Post Types"
    When I am on the "Saved templates" admin screen
    Then I should see "Saved Templates"
    And the saved templates should list "Call to action"
    When I am on the "Page builder tools" admin screen
    Then I should see "Regenerate"
